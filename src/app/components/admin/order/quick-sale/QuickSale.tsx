"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Input,
  Button,
  Segmented,
  InputNumber,
  DatePicker,
  Empty,
  Space,
  Switch,
  Typography,
  Tag,
  Popover,
  notification,
} from "antd";
import dayjs, { Dayjs } from "dayjs";
import {
  SearchOutlined,
  CameraOutlined,
  DeleteOutlined,
  EditOutlined,
  CloseOutlined,
  AppstoreOutlined,
  DownOutlined,
  WalletOutlined,
  MobileOutlined,
  CreditCardOutlined,
  SwapOutlined,
} from "@ant-design/icons";
import { ProductImage } from "@/app/components/products/ProductImage";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useFeatureGate } from "@/lib/hook/useFeatureGate";
import { useStore } from "@/lib/hook/stores/useStore";
import { getCustomersWithDue } from "@/lib/queries/customers/getCustomersWithDue";
import { lookupCustomerNameByPhone } from "@/lib/queries/customers/lookupCustomerNameByPhone";
import { normalizePhone } from "@/lib/utils/normalizePhone";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import dataService from "@/lib/queries/dataService";
import {
  getProductsWithVariants,
  ProductWithVariants,
  ProductVariant,
} from "@/lib/queries/products/getProductsWithVariants";
import { getCategoriesQuery } from "@/lib/queries/categories/getCategories";
import {
  ProductStatus,
  PaymentMethod,
  OrderStatus,
  PaymentStatus,
  DeliveryOption,
} from "@/lib/types/enums";
import { CreateOrderData, OrderProduct } from "@/lib/types/order";
import { sanitizeFilename } from "@/lib/utils/printWindow";
import { generateReceiptPdfSet } from "@/lib/utils/generateReceiptPdf";
import { unlockBeepAudio, playBeep } from "@/lib/utils/beep";
import { useHardwareBarcodeScanner } from "@/lib/hook/useHardwareBarcodeScanner";
import { getStorePublicUrl, extractProductSlugFromScannedText } from "@/lib/utils/productQr";
import { getOrCreateCustomerByPhone } from "@/lib/queries/customers/getOrCreateCustomerByPhone";
import { findMemberByNumber, previewMemberDiscount } from "@/lib/queries/membership/memberDiscount";
import type { MemberDiscountResult } from "@/lib/queries/membership/membershipTypes";
import { recordCustomerPayment } from "@/lib/queries/customers/recordCustomerPayment";
import VariantPickerModal from "./VariantPickerModal";
import ReceiptPreviewModal from "./ReceiptPreviewModal";
import ScanToAddModal, { type ScanResult } from "./ScanToAddModal";
import { PAYMENT_LABELS } from "@/lib/utils/paymentLabels";
import { SPLIT_METHODS, type PaymentSplitPart } from "@/lib/utils/paymentSplit";
import FeatureLocked from "@/app/components/admin/common/FeatureLocked";
import { ExchangeDrawer } from "@/app/components/admin/order/exchange/ExchangeDrawer";
import { ExchangeFinder } from "@/app/components/admin/order/exchange/ExchangeFinder";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { useBranches } from "@/lib/context/BranchContext";
import { WorkBranchPicker } from "@/app/components/admin/branches/WorkBranchPicker";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useBundleChoice, sameBundleChoice, type BundleChoice } from "@/app/components/admin/order/useBundleChoice";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { MenuLabel } from "@/app/components/admin/common/MenuLabel";
import { branchReceiptLines } from "@/lib/utils/invoiceStore";
import { invoiceUnitPrice, invoicePriceMarkup } from "@/lib/utils/invoicePrice";
import { giftName, giftUnits, isGiftLine, removeGift, unitsOfProduct } from "@/lib/utils/giftLine";
import { GiftToggle } from "@/app/components/admin/order/common/GiftToggle";

import { formatDateTime } from "@/lib/utils/formatDate";
const { Text, Title } = Typography;

// How many product cards are drawn at a time. Drawing the whole catalog made the page very long and slow on a phone.
const PAGE_SIZE = 24;

function getEffectivePrice(product: ProductWithVariants): number {
  return product.discounted_price && product.discounted_price > 0
    ? product.discounted_price
    : product.base_price || 0;
}
// Card price: for a product with active variants, the lowest active variant's
// price (the product's own price is hidden for variant products and can be
// stale); otherwise the product's price.
function getCardPrice(product: ProductWithVariants): number {
  const variantPrices = (product.product_variants || [])
    .filter((v) => v.is_active)
    .map(getVariantEffectivePrice)
    .filter((price) => price > 0);
  return variantPrices.length > 0 ? Math.min(...variantPrices) : getEffectivePrice(product);
}
// Use raw quantity_available (not net of reservations) — Admin can sell
// against physical stock; reservation deduction is for customer checkout
// only (see OrderDetails.tsx's getAvailableQuantity for the same rule).
function getAvailableQuantity(product: ProductWithVariants): number {
  const stock = product.product_inventory[0];
  if (!stock) return 0;
  return Math.max(0, stock.quantity_available);
}
// Same fallback as the Stock List when a product has no low-stock level set.
const DEFAULT_LOW_STOCK_THRESHOLD = 10;
// What the card shows: units on hand (a product with variants: all its active variants together)
// and whether that is at or below the low-stock level.
function getCardStock(product: ProductWithVariants): { total: number; low: boolean } {
  const activeVariants = (product.product_variants || []).filter((v) => v.is_active);
  const total =
    activeVariants.length > 0
      ? activeVariants.reduce((sum, v) => sum + getVariantAvailableQuantity(v), 0)
      : getAvailableQuantity(product);
  const threshold =
    (activeVariants.length > 0 ? activeVariants[0].product_inventory[0]?.low_stock_threshold : null) ||
    product.product_inventory[0]?.low_stock_threshold ||
    DEFAULT_LOW_STOCK_THRESHOLD;
  return { total, low: total > 0 && total <= threshold };
}
function getVariantEffectivePrice(variant: ProductVariant): number {
  return variant.discounted_price && variant.discounted_price > 0
    ? variant.discounted_price
    : variant.base_price || 0;
}
function getVariantAvailableQuantity(variant: ProductVariant): number {
  const stock = variant.product_inventory[0];
  if (!stock) return 0;
  return Math.max(0, stock.quantity_available);
}
// Mirrors ProductTable.tsx's getProductImage — same fallback order (product
// primary image → product's first image → a variant's primary/first image).
function getProductImage(product: ProductWithVariants): string | null {
  const img =
    product.product_images?.find((i) => i.is_primary) ||
    product.product_images?.[0] ||
    product.product_variants?.flatMap((v) => v.product_images || []).find((i) => i.is_primary) ||
    product.product_variants?.flatMap((v) => v.product_images || [])[0];
  return img?.image_url || null;
}

export default function QuickSale() {
  const router = useRouter();
  const { user, storeSlug } = useCurrentUser();
  const { store } = useStore(user?.store_id ?? null);
  const { loading: posFeatureLoading, allowed: posAllowed } = useFeatureGate(
    user?.store_id,
    "pos",
  );
  const { icon: currencyIconRaw, loading: currencyLoading } = useUserCurrencyIcon();
  // icon is typed ReactNode (some currencies render as an icon component),
  // but every place here needs a plain string — safe today since only BDT
  // ("৳", a plain string) is an active currency (see Currency enum).
  const currencyIcon =
    !currencyLoading && typeof currencyIconRaw === "string" ? currencyIconRaw : "৳";

  const [products, setProducts] = useState<ProductWithVariants[]>([]);
  // Stores with branches: a Quick Sale comes out of your work branch, which is
  // the header's branch or (with "All branches") the last one you sold from.
  const { enabled: branchesOn, workBranchId, workBranch } = useBranches();
  const saleBranchId = branchesOn ? workBranchId : null;
  const needsBranchPick = branchesOn && !workBranchId;
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [storeCategories, setStoreCategories] = useState<{ id: string; name: string }[]>([]);

  const [cart, setCart] = useState<OrderProduct[]>([]);
  const [discount, setDiscount] = useState(0);
  const { can, limits } = usePermissions();
  const t = useTranslation();
  const { askBundleChoice, modal: bundleChoiceModal } = useBundleChoice();
  const n = useLocalNum();
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  // Split payment: what the customer paid by each method (blank = nothing by it).
  const [splitAmounts, setSplitAmounts] = useState<Record<string, number | null>>({});
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  // Whether the typed phone belongs to a saved customer. Their saved name
  // fills the name field (nameFromSaved) and isn't renamed by a sale.
  const [customerMatch, setCustomerMatch] = useState<"existing" | "new" | null>(null);
  const [nameFromSaved, setNameFromSaved] = useState(false);
  const [matchedCustomerId, setMatchedCustomerId] = useState<string | null>(null);
  // What this customer already owes at this store (this branch, with branches).
  const [previousDue, setPreviousDue] = useState(0);
  // The matched customer's membership and what it takes off this cart (null = not a member).
  const [memberInfo, setMemberInfo] = useState<MemberDiscountResult | null>(null);
  const [memberNumber, setMemberNumber] = useState("");
  const [memberLooking, setMemberLooking] = useState(false);
  const [memberMessage, setMemberMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [cashReceived, setCashReceived] = useState<number | null>(null);
  const [isDueSale, setIsDueSale] = useState(false);
  const [amountReceivedNow, setAmountReceivedNow] = useState<number | null>(null);
  // Optional — defaults to today, same as the Create Order flow's Order Date.
  // Lets a cashier record a sale that actually happened on an earlier day
  // (e.g. entering yesterday's counter slips) so it lands in the right day's
  // register audit / reports, which filter on order_date.
  const [orderDate, setOrderDate] = useState<Dayjs>(dayjs());
  const [submitting, setSubmitting] = useState(false);

  const [variantPickerProduct, setVariantPickerProduct] =
    useState<ProductWithVariants | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [exchangeNumber, setExchangeNumber] = useState<string | null>(null);

  const [receiptPdfBlob, setReceiptPdfBlob] = useState<Blob | null>(null);
  const [customerCopyBlob, setCustomerCopyBlob] = useState<Blob | null>(null);
  const [shopCopyBlob, setShopCopyBlob] = useState<Blob | null>(null);
  const [receiptFileName, setReceiptFileName] = useState("");
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);

  // Briefly highlights the cart row a scan (or tap) just touched, so the
  // "✓ Added" confirmation has a second, harder-to-miss signal than a
  // status line under the camera view.
  const [flashKey, setFlashKey] = useState<string | null>(null);
  // The cart line whose sale price is being changed, and the price typed so far.
  const [priceEditIndex, setPriceEditIndex] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState<number | null>(null);

  // Product list: how many cards are drawn, and grid or list.
  const [shown, setShown] = useState(PAGE_SIZE);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  // Phones: the sale opens as a bottom sheet over the product list.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  // Every category in a wrapped panel, for shops with more categories than fit in the row.
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  // How many units of each product are in the sale, for the badge on its card.
  const cartUnits = useMemo(() => {
    const units = new Map<string, number>();
    for (const item of cart) units.set(item.product_id, (units.get(item.product_id) ?? 0) + item.quantity);
    return units;
  }, [cart]);
  const cartUnitsTotal = cart.reduce((sum, item) => sum + item.quantity, 0);

  // A list is quicker to scan on a phone.
  useEffect(() => {
    if (window.innerWidth < 640) setViewMode("list");
  }, []);
  useEffect(() => {
    setShown(PAGE_SIZE);
  }, [search, categoryId, saleBranchId]);
  useEffect(() => {
    if (cart.length === 0) setSheetOpen(false);
  }, [cart.length]);
  useEffect(() => {
    if (isDueSale) setCustomerOpen(true);
  }, [isDueSale]);
  // The page behind the sheet should not scroll under the finger.
  useEffect(() => {
    if (!sheetOpen) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Sits under pop-ups and notifications (z 1030+), so the layout's floating "Back to top" button is hidden meanwhile (globals.css).
    document.body.dataset.saleSheet = "open";
    return () => {
      document.body.style.overflow = before;
      delete document.body.dataset.saleSheet;
    };
  }, [sheetOpen]);

  // A known phone number fills in that customer's saved name; a new one
  // leaves the name for the cashier to type.
  const storeIdForLookup = user?.store_id;
  // Memberships are a plan feature: stores without it see no member box and get no member discount.
  const { allowed: membershipAllowed } = useFeatureGate(user?.store_id, "customer_membership");
  useEffect(() => {
    const digits = normalizePhone(walkInPhone);
    if (!storeIdForLookup || !digits || digits.length < 10) {
      setCustomerMatch(null);
      setMatchedCustomerId(null);
      if (nameFromSaved) {
        setWalkInName("");
        setNameFromSaved(false);
      }
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await lookupCustomerNameByPhone(storeIdForLookup, walkInPhone);
        if (cancelled) return;
        if (result.found) {
          setCustomerMatch("existing");
          setMatchedCustomerId(result.id);
          if (result.name) {
            setWalkInName(result.name);
            setNameFromSaved(true);
          }
        } else {
          setCustomerMatch("new");
          setMatchedCustomerId(null);
          if (nameFromSaved) {
            setWalkInName("");
            setNameFromSaved(false);
          }
        }
      } catch {
        if (!cancelled) setCustomerMatch(null);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // nameFromSaved is read only to clear an auto-filled name; including it
    // would re-run the lookup right after filling it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walkInPhone, storeIdForLookup]);

  // Same due the Customer Dues page shows for this customer, for the branch
  // the sale is made from (the whole store when there are no branches).
  useEffect(() => {
    if (!storeIdForLookup || !matchedCustomerId) {
      setPreviousDue(0);
      return;
    }
    let cancelled = false;
    getCustomersWithDue(storeIdForLookup, saleBranchId, branchesOn, matchedCustomerId)
      .then((rows) => {
        if (cancelled) return;
        setPreviousDue(rows.reduce((sum, row) => sum + row.total_due, 0));
      })
      .catch(() => {
        if (!cancelled) setPreviousDue(0);
      });
    return () => {
      cancelled = true;
    };
  }, [storeIdForLookup, matchedCustomerId, saleBranchId, branchesOn]);
  // The member discount for the matched customer, worked out on the server and
  // refreshed as the cart changes. The sale checks it again when it is saved.
  useEffect(() => {
    if (!storeIdForLookup || !matchedCustomerId || !membershipAllowed) {
      setMemberInfo(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await previewMemberDiscount(
        storeIdForLookup,
        matchedCustomerId,
        cart.map((it) => ({ productId: it.product_id, quantity: it.quantity, unitPrice: it.unit_price })),
      );
      if (!cancelled) setMemberInfo(result.membership ? result : null);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [storeIdForLookup, matchedCustomerId, membershipAllowed, cart]);

  useEffect(() => {
    if (!flashKey) return;
    const t = setTimeout(() => setFlashKey(null), 900);
    return () => clearTimeout(t);
  }, [flashKey]);

  // Loads the full active catalog (bundles included) once (no server-side search)
  // so the tap grid feels instant and "Scan to Add" always has the complete
  // set to match a scanned slug against — unlike the paginated/searched
  // picker in the Create Order flow, this is optimized for speed over a
  // huge catalog.
  const fetchProducts = useCallback(async () => {
    if (!user?.store_id) return;
    setLoadingProducts(true);
    try {
      const res = await getProductsWithVariants({
        storeId: user.store_id,
        status: ProductStatus.ACTIVE,
        withCounts: false,
        // Stores with branches sell from the selected branch's shelf.
        branchId: saleBranchId,
      });
      setProducts(res.data);
    } catch (err) {
      console.error("Failed to load products for Quick Sale:", err);
    } finally {
      setLoadingProducts(false);
    }
  }, [user?.store_id, saleBranchId]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Names for every category a product sits in, not only its main one.
  useEffect(() => {
    if (!user?.store_id) return;
    getCategoriesQuery(user.store_id).then(({ data, error }) => {
      if (error) {
        console.error("Failed to load categories for Quick Sale:", error);
        return;
      }
      setStoreCategories((data ?? []).map((c) => ({ id: c.id, name: c.name })));
    });
  }, [user?.store_id]);

  // Only categories that at least one loaded product sits in, so a chip never
  // leads to an empty grid.
  const usedCategoryIds = new Set(products.flatMap((p) => p.category_ids));
  const categories = storeCategories.filter((c) => usedCategoryIds.has(c.id));

  const visibleProducts = products.filter((p) => {
    if (categoryId && !p.category_ids.includes(categoryId)) return false;
    if (search.trim() && !p.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });
  const pagedProducts = visibleProducts.slice(0, shown);

  const addToCart = (
    product: ProductWithVariants,
    variant?: ProductVariant,
    qty: number = 1,
    bundle?: BundleChoice,
  ) => {
    if (product.product_type === "bundle" && !bundle) {
      void askBundleChoice(product, (choice) => addToCart(product, variant, qty, choice));
      return;
    }
    if (bundle && cart.some((it) => it.product_id === product.id && !sameBundleChoice(it.bundle_selections, bundle.selections))) {
      notification.warning({ message: t.admin.bundleChoiceInCart });
      return;
    }
    const unitPrice = variant ? getVariantEffectivePrice(variant) : getEffectivePrice(product);
    const available = variant
      ? getVariantAvailableQuantity(variant)
      : getAvailableQuantity(product);
    const costPrice = variant ? (variant.tp_price ?? null) : (product.tp_price ?? null);
    // A product with no TP cannot be sold from here: its profit would be counted as free. Bundles take the TP of their parts.
    if (product.product_type !== "bundle" && !(Number(costPrice) > 0)) {
      notification.error({ message: t.admin.npBlockTitle, description: t.admin.npBlockBody.replace("{name}", variant ? `${product.name} · ${variant.variant_name}` : product.name) });
      return;
    }
    const flashItemKey = `${product.id}:${variant?.id ?? ""}`;

    // Mirrors the existing/new-item stock capping below, computed against the
    // current render's cart snapshot — good enough for a cosmetic flash cue,
    // where setCart's functional form (not this) is what guarantees the cart
    // itself stays correct under rapid calls.
    // Paid and free units of the product share its stock.
    const willAdd = available - unitsOfProduct(cart, product.id, variant?.id) >= 1;
    if (willAdd) setFlashKey(flashItemKey);

    setCart((prev) => {
      const idx = prev.findIndex(
        (it) => !isGiftLine(it) && it.product_id === product.id && (it.variant_id || undefined) === variant?.id,
      );
      const inCart = unitsOfProduct(prev, product.id, variant?.id);
      if (idx !== -1) {
        const cappedQty = Math.min(prev[idx].quantity + qty, available - (inCart - prev[idx].quantity));
        if (cappedQty <= prev[idx].quantity) {
          notification.warning({ message: "No more stock available for this item." });
          return prev;
        }
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: cappedQty,
          total_price: unitPrice * cappedQty,
        };
        return updated;
      }
      const cappedQty = Math.min(qty, available - inCart);
      if (cappedQty < 1) {
        notification.warning({ message: "This item is out of stock." });
        return prev;
      }
      return [
        ...prev,
        {
          product_id: product.id,
          variant_id: variant?.id,
          product_name: product.name,
          variant_name: variant?.variant_name || bundle?.label || undefined,
          ...(bundle?.selections ? { bundle_selections: bundle.selections } : {}),
          variant_details: variant
            ? {
                variant_name: variant.variant_name,
                color: variant.color,
                base_price: variant.base_price,
                discounted_price: variant.discounted_price,
              }
            : undefined,
          quantity: cappedQty,
          unit_price: unitPrice,
          total_price: unitPrice * cappedQty,
          cost_price: costPrice,
        },
      ];
    });
  };

  const handleTapProduct = (product: ProductWithVariants): "added" | "variant-needed" => {
    const activeVariants = (product.product_variants || []).filter((v) => v.is_active);
    if (activeVariants.length > 0) {
      setVariantPickerProduct(product);
      return "variant-needed";
    }
    addToCart(product);
    return "added";
  };

  // Shared by both scan input channels — a physical scanner gun's keyboard
  // input below, and the camera modal's decoded QR/barcode text — so a scan
  // resolves identically no matter which device or code type produced it.
  // A physical scanner "types" whatever it decodes regardless of symbology
  // (a 2D-capable one reading a printed QR emits the same product-page URL
  // a phone camera would decode, not a SKU), and the camera modal now reads
  // both a QR and a 1D barcode itself — so a CODE128 barcode's exact SKU is
  // checked first (resolves straight to one specific row — the product
  // itself, or the one variant whose own SKU matched, no variant picker
  // ever needed), and only if nothing matches as a SKU is the text tried as
  // a scanned QR URL instead, going through the same "does this product
  // need a variant picker" branch a tap already uses, since a QR only
  // identifies the product, not a specific variant. Not wrapped in
  // useCallback — useHardwareBarcodeScanner re-reads its callback via a ref
  // every render, so a fresh closure here each time (always seeing the
  // current `products`) is exactly what it expects, not a memoization gap.
  const handleBarcodeScanned = (code: string): ScanResult => {
    for (const product of products) {
      if (product.sku === code) {
        addToCart(product);
        playBeep();
        return { outcome: "added", productName: product.name };
      }
      const variant = (product.product_variants || []).find((v) => v.is_active && v.sku === code);
      if (variant) {
        addToCart(product, variant);
        playBeep();
        return { outcome: "added", productName: product.name };
      }
    }

    const slug = extractProductSlugFromScannedText(code);
    if (slug) {
      const product = products.find((p) => p.slug === slug);
      if (!product) return { outcome: "not-found" };
      playBeep();
      const tapOutcome = handleTapProduct(product);
      return { outcome: tapOutcome, productName: product.name };
    }

    // Neither a known SKU nor a recognizable product URL — for the hardware
    // listener this is silently ignored (see its own "no sound for a
    // near-miss" note); the camera modal below turns this into a status
    // message instead, since there a miss is something the cashier is
    // actively watching for.
    return { outcome: "invalid" };
  };

  useHardwareBarcodeScanner(handleBarcodeScanned);

  const updateCartQty = (index: number, newQty: number) => {
    setCart((prev) => {
      const item = prev[index];
      const product = products.find((p) => p.id === item.product_id);
      const variant = product?.product_variants?.find((v) => v.id === item.variant_id);
      const available = variant
        ? getVariantAvailableQuantity(variant)
        : product
          ? getAvailableQuantity(product)
          : newQty;
      const others = unitsOfProduct(prev, item.product_id, item.variant_id) - item.quantity;
      const clamped = Math.max(1, Math.min(newQty, available ? available - others : newQty));
      const updated = [...prev];
      updated[index] = { ...item, quantity: clamped, total_price: item.unit_price * clamped };
      return updated;
    });
  };

  const removeFromCart = (index: number) => {
    setPriceEditIndex(null);
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  // A platform with its own (higher) MRP: the line keeps the product's price in
  // unit_price and only the invoice shows the changed one — the difference is
  // booked as an extra charge. A price at or below the MRP clears it.
  const setLineInvoicePrice = (index: number, price: number | null) => {
    setCart((prev) => {
      const updated = [...prev];
      const item = updated[index];
      if (!item) return prev;
      updated[index] = {
        ...item,
        invoice_unit_price: price != null && price > item.unit_price ? price : null,
      };
      return updated;
    });
    setPriceEditIndex(null);
  };

  const subtotal = cart.reduce((sum, it) => sum + it.total_price, 0);
  // What the changed prices add on top of the products' own prices.
  const priceMarkup = invoicePriceMarkup(cart);
  const memberDiscount = Math.min(memberInfo?.discount ?? 0, subtotal);
  const total = Math.max(0, subtotal - memberDiscount - discount + additionalCharges + priceMarkup);

  // Types a membership number (as printed on the card) to fill in who is buying:
  // the member's phone goes into the customer field and the usual lookup does the rest.
  const handleFindMember = async () => {
    if (!user?.store_id || !memberNumber.trim()) return;
    setMemberLooking(true);
    setMemberMessage(null);
    try {
      const found = await findMemberByNumber(user.store_id, memberNumber);
      if (!found) {
        setMemberMessage({ text: t.admin.mbMemberNotFound, ok: false });
      } else if (!found.customerPhone) {
        setMemberMessage({ text: t.admin.mbMemberNoPhone, ok: false });
      } else {
        setWalkInPhone(found.customerPhone);
        setMemberMessage(
          found.status === "expired"
            ? { text: t.admin.mbMemberExpired, ok: false }
            : { text: `${found.customerName} · ${found.planName}`, ok: true },
        );
      }
    } finally {
      setMemberLooking(false);
    }
  };

  // Staff: the role's discount cap (amount and/or % of subtotal). The server
  // enforces the same cap; this just stops the cashier typing past it.
  const canDiscount = can("pos.discount");
  const canTakeReturn = can("pos.add") && (can("orders.edit") || can("orders.change_status"));
  const discountCap = Math.min(
    limits.max_discount_amount ?? Infinity,
    limits.max_discount_percent !== undefined
      ? Math.floor((subtotal * limits.max_discount_percent) / 100)
      : Infinity,
  );
  const changeDue =
    !isDueSale && paymentMethod === PaymentMethod.CASH && cashReceived != null
      ? Math.max(0, cashReceived - total)
      : null;
  const isSplit = paymentMethod === PaymentMethod.SPLIT;
  const splitParts: PaymentSplitPart[] = SPLIT_METHODS.map((method) => ({
    method,
    amount: Math.round((splitAmounts[method] || 0) * 100) / 100,
  })).filter((p) => p.amount > 0);
  const splitTotal = splitParts.reduce((sum, p) => sum + p.amount, 0);
  // Paid in full, the parts must make up the whole total; on a due sale they
  // are what was received now, so they only must not go over it.
  const splitRemaining = total - splitTotal;
  const splitValid =
    splitParts.length >= 2 &&
    splitRemaining >= -0.01 &&
    (isDueSale || splitRemaining <= 0.01);
  const receivedNow = isDueSale
    ? Math.min(Math.max((isSplit ? splitTotal : amountReceivedNow) || 0, 0), total)
    : total;
  const dueAmount = isDueSale ? Math.max(0, total - receivedNow) : 0;
  const canCompleteSale =
    !needsBranchPick &&
    cart.length > 0 &&
    (!isSplit || splitValid) &&
    (!isDueSale || (walkInName.trim() !== "" && walkInPhone.trim() !== ""));

  const printReceipt = async (order: {
    orderNumber: string;
    /** The saved order, so printing the receipt can mark it as printed. */
    orderId: string | null;
    items: OrderProduct[];
    subtotal: number;
    discount: number;
    memberDiscount: number;
    additionalCharges: number;
    total: number;
    paymentMethod: PaymentMethod;
    /** A split sale: what came in by each method, printed under the payment line. */
    paymentSplit: PaymentSplitPart[] | null;
    cashReceived: number | null;
    changeDue: number | null;
    paidNow: number | null;
    due: number | null;
    customerName: string | null;
    customerPhone: string | null;
    /** Printed under the order number: the member's number and whatever name and phone were entered. */
    customerBlock: { name: string | null; phone: string | null; memberNumber: string | null };
    previousDue: number | null;
    date: Date;
  }) => {
    const storeDisplayName = store?.store_name || "My Shop";
    const logoUrl = store?.logo_url;

    // A QR on the receipt pointing at the shop's own storefront (not a
    // product) — lets a walk-in customer find/shop with the store online
    // later. Just the URL: generateReceiptPdfSet draws it as vector
    // rectangles itself (see pdfQr.ts), no pre-rendered image needed.
    const shopQrUrl = storeSlug ? getStorePublicUrl(storeSlug) : null;

    // A real PDF, not a browser print() of HTML: the 58mm thermal-roll page
    // size is baked into the file itself, so it survives mobile print
    // pipelines (iOS AirPrint, Android print bridges like RawBT) that
    // otherwise silently substitute a Letter/A4 page for anything printed
    // as HTML — see generateReceiptPdf.ts for the full reasoning. Customer
    // and shop copies are also generated as separate single-page PDFs (not
    // just the combined 2-pager) so each can be printed as its own job.
    const { combined, customerCopy, shopCopy } = await generateReceiptPdfSet({
      storeName: storeDisplayName,
      // Stores with branches: the branch the sale was made at.
      branchLines: branchesOn ? branchReceiptLines(workBranch) : [],
      logoUrl,
      dateLabel: formatDateTime(order.date),
      orderNumber: order.orderNumber,
      items: order.items.map((it) => ({
        name: giftName(it.product_name + (it.variant_name ? ` (${it.variant_name})` : ""), it, currencyIcon),
        qty: it.quantity,
        amount: invoiceUnitPrice(it) * it.quantity,
      })),
      subtotal: order.subtotal,
      discount: order.discount,
      memberDiscount: order.memberDiscount,
      additionalCharges: order.additionalCharges,
      total: order.total,
      paymentLabel: PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod,
      paymentParts: order.paymentSplit?.map((p) => ({
        label: PAYMENT_LABELS[p.method] || p.method,
        amount: p.amount,
      })),
      cashReceived: order.cashReceived,
      changeDue: order.changeDue,
      paidNow: order.paidNow,
      due: order.due,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      customerBlock: order.customerBlock,
      previousDue: order.previousDue,
      currencyIcon,
      shopQrUrl,
    });

    const fileTitle = sanitizeFilename(`${storeDisplayName}-${order.orderNumber}`);
    setReceiptPdfBlob(combined);
    setCustomerCopyBlob(customerCopy);
    setShopCopyBlob(shopCopy);
    setReceiptFileName(`${fileTitle}.pdf`);
    setReceiptOrderId(order.orderId);
    setReceiptPreviewOpen(true);
  };

  const handleCompleteSale = async () => {
    if (!user?.store_id || !canCompleteSale) return;
    setSubmitting(true);
    try {
      // A due sale needs a real customer record (not just free-text name/
      // phone) so the balance can be found and collected again later — see
      // getOrCreateCustomerByPhone.ts. A fully-paid sale doesn't strictly
      // need one, but if a phone number was entered anyway, resolve it the
      // same way — otherwise a walk-in who's already a known customer gets
      // this sale recorded as free-text only, invisible to their order
      // history/dashboard totals, instead of linked to their existing record.
      let customerId: string | undefined;
      const trimmedPhone = walkInPhone.trim();
      if (isDueSale || trimmedPhone) {
        const customerResult = await getOrCreateCustomerByPhone(
          user.store_id,
          walkInName.trim(),
          trimmedPhone,
        );
        if (customerResult.customerId) {
          customerId = customerResult.customerId;
        } else if (isDueSale) {
          notification.error({
            message: "Couldn't save due sale",
            description: customerResult.error || "Could not resolve the customer record.",
          });
          setSubmitting(false);
          return;
        }
        // Non-due sale: resolving/creating the customer record failed —
        // don't block an otherwise-complete cash sale over it, just record
        // it as a walk-in (raw name/phone text only), same as before.
      }

      // The member discount on screen is checked once more with the customer the
      // sale is really saved under; if it moved, show the new total and stop.
      if (customerId) {
        const fresh = await previewMemberDiscount(
          user.store_id,
          customerId,
          cart.map((it) => ({ productId: it.product_id, quantity: it.quantity, unitPrice: it.unit_price })),
        );
        if (Math.abs(Math.min(fresh.discount, subtotal) - memberDiscount) > 0.01) {
          setMemberInfo(fresh.membership ? fresh : null);
          notification.warning({ message: t.admin.mbMemberChanged });
          setSubmitting(false);
          return;
        }
      }

      // Same order-number shape as the Create Order flow (see CreateOrder.tsx)
      // so Quick Sale numbers look at home next to every other order.
      const now = new Date();
      const yy = now.getFullYear().toString().slice(2);
      const mm = (now.getMonth() + 1).toString().padStart(2, "0");
      const dd = now.getDate().toString().padStart(2, "0");
      const uid = crypto.randomUUID().replace(/-/g, "").substring(0, 5).toUpperCase();
      const storeTag = (store?.store_name || "STORE").replace(/\s+/g, "").toUpperCase().slice(0, 10);
      const orderNumber = `${storeTag}-${yy}${mm}${dd}-${uid}`;

      // "Cash received" on screen is optional (a cashier ringing up exact
      // change often just skips it), but the printed receipt should still
      // always show what was received and any change — defaulting to the
      // full total (i.e. no change) when it was left blank, rather than
      // omitting both lines entirely. Persisted on the order too, so a
      // reprint later (e.g. after a reload wiped this page's state) can
      // reconstruct the same "Cash received"/"Change due" lines.
      const isCashSale = !isDueSale && paymentMethod === PaymentMethod.CASH;
      const receiptCashReceived = isCashSale ? (cashReceived ?? total) : null;

      const orderData: CreateOrderData = {
        storeId: user.store_id,
        orderNumber,
        customerInfo: {
          name: walkInName.trim() || "Walk-in Customer",
          phone: walkInPhone.trim() || "N/A",
          address: "In-store purchase",
          city: "N/A",
          deliveryOption: DeliveryOption.IN_SHOP,
          email: "",
          postal_code: "",
          customer_id: customerId,
        },
        orderProducts: cart,
        subtotal,
        taxAmount: 0,
        // The order's whole discount: what the cashier gave plus the member discount.
        discount: discount + memberDiscount,
        ...(memberDiscount > 0 ? { membershipDiscount: memberDiscount } : {}),
        // Changed prices are booked like an extra charge; subtotal stays at the products' prices.
        additionalCharges: additionalCharges + priceMarkup,
        deliveryCost: 0,
        totalAmount: total,
        status: OrderStatus.DELIVERED,
        // Goods leave the counter either way — only the payment status
        // reflects whether the full total was actually collected.
        paymentStatus:
          isDueSale && dueAmount > 0.01 ? PaymentStatus.PENDING : PaymentStatus.PAID,
        paymentMethod,
        paymentSplit: isSplit ? splitParts : null,
        deliveryOption: DeliveryOption.IN_SHOP,
        // Quick Sale orders are created already DELIVERED, so the Delivery
        // Courier field locks immediately and can never be set afterward —
        // "shop" (the built-in in-store pickup courier every store gets,
        // see the 20260901010000 migration) has to be set here at creation
        // time or the field is stuck permanently blank.
        courier: "shop",
        channel: "pos",
        currency: "BDT",
        cashReceived: receiptCashReceived,
        branchId: saleBranchId,
        orderDate: orderDate.format("YYYY-MM-DD"),
      };

      const result = await dataService.createOrder(orderData);
      if (result.success) {
        // Record whatever was actually collected up front against the due
        // balance — pinned to this order so it's excluded from the "pool"
        // waterfall other due orders for the same customer might use.
        // A split payment is logged as one payment per method, so each
        // method's balance gets its own part.
        if (isDueSale && customerId && receivedNow > 0 && result.orderId) {
          const received: PaymentSplitPart[] = isSplit
            ? splitParts
            : [{ method: paymentMethod, amount: receivedNow }];
          for (const part of received) {
            const paymentResult = await recordCustomerPayment({
              storeId: user.store_id,
              customerId,
              orderId: result.orderId,
              amount: part.amount,
              paymentMethod: part.method,
              paymentDate: orderDate.format("YYYY-MM-DD"),
            });
            if (!paymentResult.success) {
              notification.warning({
                message: "Sale recorded, but the payment log failed",
                description: paymentResult.error,
              });
            }
          }
        }

        notification.success({
          message: "Sale completed",
          description: `Order #${orderNumber} recorded.`,
        });
        const receiptChangeDue = isCashSale
          ? Math.max(0, (cashReceived ?? total) - total)
          : null;
        await printReceipt({
          orderNumber,
          orderId: result.orderId ?? null,
          items: cart,
          // The invoice shows the changed prices, so its subtotal includes them.
          subtotal: subtotal + priceMarkup,
          discount,
          memberDiscount,
          additionalCharges,
          total,
          paymentMethod,
          paymentSplit: isSplit ? splitParts : null,
          cashReceived: receiptCashReceived,
          changeDue: receiptChangeDue,
          paidNow: isDueSale ? receivedNow : null,
          due: isDueSale ? dueAmount : null,
          customerName: isDueSale ? walkInName.trim() : null,
          customerPhone: isDueSale ? walkInPhone.trim() : null,
          customerBlock: {
            name: walkInName.trim() || null,
            phone: walkInPhone.trim() || null,
            memberNumber: memberInfo?.membership?.number ?? null,
          },
          previousDue:
            customerMatch === "existing" && previousDue > 0.01 ? previousDue : null,
          // Prints the sale's own date (back-dated when the cashier changed
          // it), keeping the current clock time since order_date has none.
          date: orderDate.hour(now.getHours()).minute(now.getMinutes()).toDate(),
        });
        setCart([]);
        setPriceEditIndex(null);
        setDiscount(0);
        setAdditionalCharges(0);
        setWalkInName("");
        setWalkInPhone("");
        setMemberNumber("");
        setMemberMessage(null);
        setCashReceived(null);
        setSheetOpen(false);
        setSplitAmounts({});
        setIsDueSale(false);
        setAmountReceivedNow(null);
        setOrderDate(dayjs());
        fetchProducts();
      } else {
        notification.error({ message: "Sale failed", description: result.error });
      }
    } catch (err) {
      notification.error({
        message: "Sale failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // How each split method looks: its name, icon and colour in the bar.
  const splitLook = (method: string) =>
    method === PaymentMethod.CASH
      ? { label: t.admin.orderPayCash, icon: <WalletOutlined />, bar: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" }
      : method === PaymentMethod.MOBILE_BANKING
        ? { label: t.admin.orderPayMobileBanking, icon: <MobileOutlined />, bar: "bg-pink-500", text: "text-pink-600 dark:text-pink-400" }
        : { label: t.admin.moBankTransfer, icon: <CreditCardOutlined />, bar: "bg-sky-500", text: "text-sky-600 dark:text-sky-400" };
  const splitBarBase = Math.max(total, splitTotal, 0.01);

  // Cash buttons: the exact total, then the next round notes.
  const quickCash = Array.from(
    new Set([total, Math.ceil(total / 100) * 100, Math.ceil(total / 500) * 500, Math.ceil(total / 1000) * 1000].map((v) => Number(v.toFixed(2)))),
  )
    .filter((v) => v > 0)
    .slice(0, 4);

  if (posFeatureLoading) {
    return (
      <div className="flex items-center justify-center min-h-[70vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-500" />
      </div>
    );
  }

  if (!posAllowed) {
    return <FeatureLocked title="Quick Sale" />;
  }

  return (
    <div className="space-y-5 pb-24 lg:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground leading-tight">
            <MenuLabel labelKey="menuQuickSale" />
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Ring up a walk-in customer without leaving the counter.
          </p>
          <WorkBranchPicker
            label={t.branches.sellingFromLabel}
            // The cart's stock was checked against the old branch.
            onBeforeChange={() => {
              if (cart.length > 0) setCart([]);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {canTakeReturn && (
            <Button icon={<SwapOutlined />} onClick={() => setFinderOpen(true)}>
              {t.admin.exAction}
            </Button>
          )}
          <Button onClick={() => router.push("/dashboard/orders/quick-sale/audit")}>
            <MenuLabel labelKey="menuRegisterAudit" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-4">
        {/* Product picker */}
        <div className="min-w-0 rounded-2xl border border-border/60 bg-card/50 p-3 sm:p-4 space-y-3">
          {/* Search and categories stay in view while the list scrolls. */}
          <div className="sticky top-0 z-10 -mx-3 -mt-3 space-y-2 rounded-t-2xl border-b border-border/60 bg-card px-3 pb-2 pt-3 sm:-mx-4 sm:-mt-4 sm:px-4 sm:pt-4">
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search products…"
                allowClear
                size="large"
                prefix={<SearchOutlined />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ flex: 1, minWidth: 0 }}
              />
              <Button
                size="large"
                icon={<CameraOutlined />}
                aria-label="Scan to Add"
                onClick={() => {
                  // Unlocking here (a direct tap) rather than inside the scan
                  // loop later — iOS Safari only lets an AudioContext produce
                  // sound if it's created/resumed synchronously inside a real
                  // user gesture like this click.
                  unlockBeepAudio();
                  setScanOpen(true);
                }}
              >
                <span className="hidden sm:inline">Scan to Add</span>
              </Button>
            </div>

            {categories.length > 0 && (
              <>
                <div className="flex items-center gap-1.5">
                  {/* The row scrolls sideways; the fade on its right edge shows there is more. */}
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent)] pr-6">
                    <button
                      type="button"
                      onClick={() => setCategoryId(null)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                        categoryId === null
                          ? "bg-indigo-500 border-indigo-500 text-white"
                          : "bg-card border-border text-muted-foreground hover:border-indigo-400"
                      }`}
                    >
                      All
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          categoryId === cat.id
                            ? "bg-indigo-500 border-indigo-500 text-white"
                            : "bg-card border-border text-muted-foreground hover:border-indigo-400"
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCategoriesOpen((open) => !open)}
                    aria-expanded={categoriesOpen}
                    aria-label={t.admin.qsAllCategories}
                    title={t.admin.qsAllCategories}
                    className={`mb-1 flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                      categoriesOpen
                        ? "border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"
                        : "border-border bg-card text-muted-foreground hover:border-indigo-400"
                    }`}
                  >
                    <AppstoreOutlined />
                    <span className="hidden sm:inline">{t.admin.qsAllCategories}</span>
                  </button>
                </div>
                {categoriesOpen && (
                  <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-xl bg-muted/50 p-2">
                    {[{ id: null, name: "All" }, ...categories].map((cat) => (
                      <button
                        key={cat.id ?? "all"}
                        type="button"
                        onClick={() => {
                          setCategoryId(cat.id);
                          setCategoriesOpen(false);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          categoryId === cat.id
                            ? "bg-indigo-500 border-indigo-500 text-white"
                            : "bg-card border-border text-muted-foreground hover:border-indigo-400"
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {t.admin.qsProductCount.replace("{n}", n(visibleProducts.length))}
              </span>
              <Segmented
                size="small"
                value={viewMode}
                onChange={(v) => setViewMode(v as "grid" | "list")}
                options={[
                  { label: t.admin.qsViewGrid, value: "grid" },
                  { label: t.admin.qsViewList, value: "list" },
                ]}
              />
            </div>
          </div>

          {loadingProducts ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading products…
            </div>
          ) : visibleProducts.length === 0 ? (
            <Empty description="No active products found" />
          ) : (
            <>
              <div
                className={
                  viewMode === "list"
                    ? "grid grid-cols-1 gap-1.5"
                    : "grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5"
                }
              >
                {pagedProducts.map((product) => {
                  const available = getAvailableQuantity(product);
                  const hasVariants = (product.product_variants || []).some((v) => v.is_active);
                  const outOfStock = !hasVariants && available <= 0;
                  const cardStock = getCardStock(product);
                  const inSale = cartUnits.get(product.id) ?? 0;
                  const isList = viewMode === "list";
                  return (
                    <button
                      key={product.id}
                      onClick={() => handleTapProduct(product)}
                      disabled={outOfStock}
                      className={`relative flex rounded-xl border bg-background/60 text-left transition-all duration-150 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${
                        inSale > 0 ? "border-indigo-500 ring-1 ring-indigo-500" : "border-border"
                      } ${isList ? "flex-row items-center gap-3 p-2" : "flex-col items-start gap-1 p-3 min-h-19"}`}
                    >
                      {inSale > 0 && (
                        <span className="absolute right-1.5 top-1.5 z-10 grid h-5 min-w-5 place-items-center rounded-full bg-indigo-500 px-1 text-[11px] font-bold text-white">
                          {n(inSale)}
                        </span>
                      )}
                      <div
                        className={`relative shrink-0 overflow-hidden rounded-lg bg-muted ${
                          isList ? "h-12 w-12" : "h-16 w-full"
                        }`}
                      >
                        <ProductImage
                          src={getProductImage(product)}
                          alt=""
                          sizes={isList ? "48px" : "140px"}
                          iconClassName="h-6 w-6 text-stone-400 dark:text-gray-500"
                        />
                      </div>
                      <div className="flex w-full min-w-0 flex-1 flex-col gap-1">
                        <span title={product.name} className={`text-sm font-semibold leading-snug text-foreground break-words ${isList ? "line-clamp-2" : "line-clamp-3"}`}>
                          {product.name}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {hasVariants && (
                            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                              variants
                            </Tag>
                          )}
                          {cardStock.total <= 0 ? (
                            <Tag color="red" style={{ marginInlineEnd: 0 }}>
                              Out of stock
                            </Tag>
                          ) : (
                            <Tag color={cardStock.low ? "orange" : undefined} style={{ marginInlineEnd: 0 }}>
                              {n(cardStock.total)} left
                            </Tag>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                        {hasVariants ? "from " : ""}
                        {currencyIcon}
                        {getCardPrice(product).toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-2 pt-1 text-center">
                <div className="text-xs text-muted-foreground">
                  {t.admin.qsShowing
                    .replace("{shown}", n(pagedProducts.length))
                    .replace("{total}", n(visibleProducts.length))}
                </div>
                {visibleProducts.length > pagedProducts.length && (
                  <Button onClick={() => setShown((s) => s + PAGE_SIZE)}>
                    {t.admin.qsShowMore.replace("{n}", n(Math.min(PAGE_SIZE, visibleProducts.length - pagedProducts.length)))}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Cart / checkout */}
        {sheetOpen && (
          <div className="lg:hidden fixed inset-0 z-1019 bg-black/45" onClick={() => setSheetOpen(false)} />
        )}
        <div
          className={`fixed inset-x-0 bottom-0 z-1020 max-h-[88vh] max-lg:overflow-y-auto max-lg:overscroll-contain rounded-t-3xl border border-border/60 bg-card p-4 space-y-3 transition-transform duration-300 lg:sticky lg:top-3 lg:z-auto lg:max-h-[calc(100vh-24px)] lg:overflow-y-auto lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden lg:translate-y-0 lg:self-start lg:rounded-2xl ${
            sheetOpen ? "translate-y-0" : "translate-y-full"
          }`}
          style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto -mt-1 h-1 w-10 rounded-full bg-border lg:hidden" />
          <div className="flex items-center justify-between gap-2">
            <Title level={5} style={{ margin: 0 }}>
              Current Sale
              {cartUnitsTotal > 0 && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  · {t.admin.qsCartItems.replace("{n}", n(cartUnitsTotal))}
                </span>
              )}
            </Title>
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="lg:hidden grid h-8 w-8 place-items-center rounded-full bg-muted text-muted-foreground"
              aria-label={t.admin.qsCloseSale}
            >
              <CloseOutlined />
            </button>
          </div>

          {cart.length === 0 ? (
            <Empty description="Cart is empty — tap a product to add it." />
          ) : (
            <div className="flex flex-col divide-y divide-border/60">
              {cart.map((item, index) => (
                <div
                  key={index}
                  className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2 rounded-lg px-1 -mx-1 transition-colors duration-700 ${
                    flashKey === `${item.product_id}:${item.variant_id ?? ""}`
                      ? "bg-emerald-100 dark:bg-emerald-500/20"
                      : "bg-transparent"
                  }`}
                >
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="text-sm font-medium text-foreground leading-snug line-clamp-2 break-words">
                      {item.product_name}
                      {item.variant_name && (
                        <span className="text-muted-foreground"> · {item.variant_name}</span>
                      )}
                    </div>
                    {isGiftLine(item) ? (
                      <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        {t.admin.giftTag}{" "}
                        <span className="text-muted-foreground line-through">
                          {currencyIcon}
                          {item.gift_unit_price} each
                        </span>
                      </div>
                    ) : (
                    <Popover
                      trigger="click"
                      placement="bottomLeft"
                      open={priceEditIndex === index}
                      onOpenChange={(open) => {
                        if (open) {
                          setPriceEditIndex(index);
                          setPriceDraft(invoiceUnitPrice(item));
                        } else if (priceEditIndex === index) {
                          setPriceEditIndex(null);
                        }
                      }}
                      title={t.admin.qsPriceLabel}
                      content={
                        <div className="w-60 space-y-2">
                          <InputNumber
                            autoFocus
                            min={item.unit_price}
                            value={priceDraft}
                            onChange={(v) => setPriceDraft(v)}
                            onPressEnter={() => setLineInvoicePrice(index, priceDraft)}
                            prefix={currencyIcon}
                            aria-label={t.admin.qsPriceLabel}
                            style={{ width: "100%" }}
                          />
                          <div className="text-[11px] text-muted-foreground">
                            {t.admin.qsPriceHint}
                          </div>
                          <div className="flex justify-end gap-2">
                            {item.invoice_unit_price != null && (
                              <Button size="small" onClick={() => setLineInvoicePrice(index, null)}>
                                {t.admin.qsPriceReset}
                              </Button>
                            )}
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => setLineInvoicePrice(index, priceDraft)}
                            >
                              {t.admin.qsPriceApply}
                            </Button>
                          </div>
                        </div>
                      }
                    >
                      <button
                        type="button"
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-indigo-500"
                        aria-label={t.admin.qsChangePrice}
                        title={t.admin.qsChangePrice}
                      >
                        {item.invoice_unit_price != null ? (
                          <>
                            <span className="font-medium text-indigo-500">
                              {currencyIcon}
                              {invoiceUnitPrice(item)} each
                            </span>
                            <span className="line-through">
                              {t.admin.qsPriceMrp.replace("{price}", `${currencyIcon}${item.unit_price}`)}
                            </span>
                          </>
                        ) : (
                          <span>
                            {currencyIcon}
                            {item.unit_price} each
                          </span>
                        )}
                        <EditOutlined />
                      </button>
                    </Popover>
                    )}
                    {(canDiscount || isGiftLine(item)) && (
                      <div className="mt-1">
                        <GiftToggle
                          quantity={item.quantity}
                          isGift={isGiftLine(item)}
                          onGift={(count) => {
                            setPriceEditIndex(null);
                            setCart((prev) => giftUnits(prev, index, count));
                          }}
                          onRemove={() => {
                            setPriceEditIndex(null);
                            setCart((prev) => removeGift(prev, index));
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          item.quantity <= 1
                            ? removeFromCart(index)
                            : updateCartQty(index, item.quantity - 1)
                        }
                        className="w-9 h-9 flex items-center justify-center rounded-lg border border-border text-foreground text-base font-semibold active:scale-95 hover:border-indigo-400"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-sm font-medium tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(index, item.quantity + 1)}
                        className="w-9 h-9 flex items-center justify-center rounded-lg border border-border text-foreground text-base font-semibold active:scale-95 hover:border-indigo-400"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <span className="text-sm font-semibold w-16 text-right">
                      {currencyIcon}
                      {(invoiceUnitPrice(item) * item.quantity).toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(index)}
                      className="w-9 h-9 flex items-center justify-center rounded-lg text-red-500 active:scale-95 hover:bg-red-50 dark:hover:bg-red-500/10"
                      aria-label="Remove item"
                    >
                      <DeleteOutlined />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between text-sm">
              <Text type="secondary">Subtotal</Text>
              <Text>
                {currencyIcon}
                {(subtotal + priceMarkup).toFixed(2)}
              </Text>
            </div>
            {priceMarkup > 0 && (
              <div className="flex items-center justify-between text-xs">
                <Text type="secondary">{t.admin.qsPriceChanges}</Text>
                <Text type="secondary">
                  +{currencyIcon}
                  {priceMarkup.toFixed(2)}
                </Text>
              </div>
            )}
            {memberDiscount > 0 && memberInfo?.membership && (
              <div className="flex items-center justify-between text-sm">
                <Text type="secondary">
                  {t.admin.mbMemberDiscount} ({memberInfo.membership.number})
                </Text>
                <Text type="success">
                  −{currencyIcon}
                  {memberDiscount.toFixed(2)}
                </Text>
              </div>
            )}
            <div className="flex items-center justify-between text-sm">
              <Text type="secondary">Discount</Text>
              <div className="flex flex-col items-end gap-0.5">
                <InputNumber
                  min={0}
                  max={Number.isFinite(discountCap) ? discountCap : undefined}
                  value={discount}
                  disabled={!canDiscount}
                  onChange={(v) => setDiscount(v || 0)}
                  style={{ width: 110 }}
                />
                {canDiscount && Number.isFinite(discountCap) && (
                  <span className="text-[11px] text-muted-foreground">
                    {t.staff.discountCap.replace("{amount}", `${currencyIcon}${discountCap}`)}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between text-sm">
              <Text type="secondary">Extra charges</Text>
              <InputNumber
                min={0}
                value={additionalCharges}
                onChange={(v) => setAdditionalCharges(v || 0)}
                placeholder="Packaging, handling"
                aria-label="Extra charges"
                style={{ width: 110 }}
              />
            </div>
            <div className="flex items-center justify-between text-base font-bold border-t border-dashed border-border pt-2">
              <span>Total</span>
              <span>
                {currencyIcon}
                {total.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <Text type="secondary" className="text-xs">
                Sale date (optional)
              </Text>
              <DatePicker
                value={orderDate}
                onChange={(date) => date && setOrderDate(date)}
                disabledDate={(current) => !!current && current > dayjs().endOf("day")}
                allowClear={false}
                format="DD-MM-YYYY"
                style={{ width: 150 }}
              />
            </div>
            <Text type="secondary" className="text-[11px] block">
              Defaults to today — change it only when recording an earlier sale.
            </Text>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setCustomerOpen((open) => !open)}
                aria-expanded={customerOpen}
                className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <DownOutlined className={`transition-transform ${customerOpen ? "" : "-rotate-90"}`} />
                <span className="shrink-0">Customer {isDueSale ? "" : "(optional)"}</span>
                {!customerOpen && (walkInName.trim() || walkInPhone.trim()) && (
                  <span className="truncate font-normal">· {walkInName.trim() || walkInPhone.trim()}</span>
                )}
              </button>
              {memberInfo?.membership && (
                <Tag color="gold">
                  {t.admin.mbMemberTag} · {memberInfo.membership.number} · {memberInfo.membership.planName}
                </Tag>
              )}
              {customerMatch === "existing" && <Tag color="green">Existing customer</Tag>}
              {customerMatch === "new" && <Tag color="blue">New customer</Tag>}
            </div>
            {customerOpen && (
            <div className="space-y-2">
            {membershipAllowed && (
            <Input.Search
              placeholder={t.admin.mbMemberNumber}
              value={memberNumber}
              loading={memberLooking}
              enterButton={t.admin.mbMemberFind}
              onChange={(e) => setMemberNumber(e.target.value)}
              onSearch={handleFindMember}
              aria-label={t.admin.mbMemberNumber}
            />
            )}
            {membershipAllowed && memberMessage && (
              <Text type={memberMessage.ok ? "success" : "danger"} className="text-xs block">
                {memberMessage.text}
              </Text>
            )}
            <Space.Compact block>
              <Input
                placeholder={isDueSale ? "Phone *" : "Phone"}
                status={isDueSale && !walkInPhone.trim() ? "error" : undefined}
                value={walkInPhone}
                inputMode="tel"
                onChange={(e) => setWalkInPhone(e.target.value)}
              />
              <Input
                placeholder={isDueSale ? "Customer name *" : "Customer name"}
                status={isDueSale && !walkInName.trim() ? "error" : undefined}
                value={walkInName}
                disabled={nameFromSaved}
                onChange={(e) => setWalkInName(e.target.value)}
              />
            </Space.Compact>
            {nameFromSaved && (
              <Text type="secondary" className="text-[11px] block">
                Name comes from the saved customer — the sale is added to their record.
              </Text>
            )}
            {customerMatch === "existing" && previousDue > 0.01 && (
              <div className="flex items-center justify-between rounded-lg bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm">
                <Text type="danger">Previous due{branchesOn ? " (this branch)" : ""}</Text>
                <Text strong type="danger">
                  {currencyIcon}
                  {previousDue.toFixed(2)}
                </Text>
              </div>
            )}
            {isDueSale && (!walkInName.trim() || !walkInPhone.trim()) && (
              <Text type="danger" className="text-xs">
                Name and phone are required for a due sale, so this balance can be collected later.
              </Text>
            )}
            </div>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <Text type="secondary" className="text-xs">
              {isDueSale ? "Payment method (for the amount received now)" : "Payment method"}
            </Text>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Cash", value: PaymentMethod.CASH, icon: <WalletOutlined /> },
                { label: "Mobile Banking", value: PaymentMethod.MOBILE_BANKING, icon: <MobileOutlined /> },
                { label: "Bank / Card", value: PaymentMethod.BANK_TRANSFER, icon: <CreditCardOutlined /> },
                { label: t.admin.qsPaySplit, value: PaymentMethod.SPLIT, icon: <SwapOutlined /> },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPaymentMethod(option.value)}
                  aria-pressed={paymentMethod === option.value}
                  className={`flex flex-col items-center gap-0.5 rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
                    paymentMethod === option.value
                      ? "border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"
                      : "border-border bg-card text-foreground hover:border-indigo-400"
                  }`}
                >
                  <span className="text-lg leading-none">{option.icon}</span>
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {isSplit && (
            <div className="space-y-3 rounded-xl bg-muted/50 p-3">
              <Text type="secondary" className="text-[11px] block">
                {isDueSale ? t.admin.qsSplitDueHint : t.admin.qsSplitHint}
              </Text>

              {/* One bar for the whole total: each method fills its share, what is left stays empty. */}
              <div className="space-y-1.5">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-border/70">
                  {splitParts.map((part) => (
                    <div
                      key={part.method}
                      className={`${splitRemaining < -0.01 ? "bg-red-500" : splitLook(part.method).bar} transition-all duration-300`}
                      style={{ width: `${(part.amount / splitBarBase) * 100}%` }}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">
                    {t.admin.qsSplitPaid
                      .replace("{paid}", `${currencyIcon}${n(splitTotal.toFixed(2))}`)
                      .replace("{total}", `${currencyIcon}${n(total.toFixed(2))}`)}
                  </span>
                  {(!isDueSale || splitRemaining < -0.01) &&
                    (splitRemaining < -0.01 ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-600 dark:bg-red-500/15">
                        {t.admin.qsSplitOver} {currencyIcon}
                        {n((-splitRemaining).toFixed(2))}
                      </span>
                    ) : splitRemaining > 0.01 ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                        {t.admin.qsSplitRemaining} {currencyIcon}
                        {n(splitRemaining.toFixed(2))}
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                        ✓ {t.admin.qsSplitBalanced}
                      </span>
                    ))}
                </div>
              </div>

              {SPLIT_METHODS.map((method) => {
                const look = splitLook(method);
                const value = splitAmounts[method] ?? null;
                return (
                  <div key={method} className="rounded-xl border border-border bg-card p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`flex items-center gap-2 text-sm font-semibold ${look.text}`}>
                        <span className={`h-2.5 w-2.5 rounded-full ${look.bar}`} />
                        {look.icon}
                        <span className="text-foreground">{look.label}</span>
                      </span>
                      <InputNumber
                        min={0}
                        max={total}
                        value={value}
                        onChange={(v) => setSplitAmounts((prev) => ({ ...prev, [method]: v }))}
                        placeholder="0.00"
                        prefix={currencyIcon}
                        inputMode="decimal"
                        aria-label={look.label}
                        style={{ width: 130 }}
                      />
                    </div>
                    {((!isDueSale && splitRemaining > 0.01) || (value ?? 0) > 0) && (
                      <div className="mt-2 flex justify-end gap-1.5">
                        {(value ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setSplitAmounts((prev) => ({ ...prev, [method]: null }))}
                            className="rounded-full border border-border px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground hover:border-red-400 hover:text-red-500"
                          >
                            {t.admin.qsSplitClear}
                          </button>
                        )}
                        {!isDueSale && splitRemaining > 0.01 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSplitAmounts((prev) => ({
                                ...prev,
                                [method]: Math.round(((prev[method] || 0) + splitRemaining) * 100) / 100,
                              }))
                            }
                            className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300"
                          >
                            {t.admin.qsSplitFillRest} · {currencyIcon}
                            {n(splitRemaining.toFixed(2))}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {cart.length > 0 && splitParts.length < 2 && (
                <Text type="danger" className="text-xs block">
                  {t.admin.qsSplitNeedTwo}
                </Text>
              )}
            </div>
          )}

          {!isDueSale && paymentMethod === PaymentMethod.CASH && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-sm">
                <Text type="secondary">Cash received</Text>
                <InputNumber
                  min={0}
                  value={cashReceived}
                  onChange={(v) => setCashReceived(v)}
                  placeholder="0.00"
                  style={{ width: 110 }}
                />
              </div>
              {cart.length > 0 && quickCash.length > 0 && (
                <div className="flex flex-wrap justify-end gap-1.5">
                  {quickCash.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setCashReceived(amount)}
                      className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-foreground hover:border-indigo-400"
                    >
                      {amount === Number(total.toFixed(2)) ? `${t.admin.qsCashExact} ` : ""}
                      {currencyIcon}
                      {n(amount)}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <Text type="secondary">Change due</Text>
                <Text strong>
                  {currencyIcon}
                  {(changeDue ?? 0).toFixed(2)}
                </Text>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <div>
              <Text className="text-sm">Customer will pay later (Due)</Text>
              <div className="text-xs text-muted-foreground">
                Records a store-credit balance you can collect anytime.
              </div>
            </div>
            <Switch
              checked={isDueSale}
              onChange={(checked) => {
                setIsDueSale(checked);
                if (!checked) setAmountReceivedNow(null);
              }}
            />
          </div>

          {isDueSale && (
            <div className="space-y-2 pt-1">
              {/* A split payment's amounts are what was received now. */}
              {!isSplit && (
              <div className="flex items-center justify-between text-sm">
                <Text type="secondary">Amount received now</Text>
                <InputNumber
                  min={0}
                  max={total}
                  value={amountReceivedNow}
                  onChange={(v) => setAmountReceivedNow(v)}
                  placeholder="0.00 (fully due)"
                  style={{ width: 140 }}
                />
              </div>
              )}
              <div className="space-y-1.5 rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <Text type="secondary">This sale</Text>
                  <Text>
                    {currencyIcon}
                    {total.toFixed(2)}
                  </Text>
                </div>
                <div className="flex items-center justify-between">
                  <Text type="secondary">Paid now</Text>
                  <Text>
                    {currencyIcon}
                    {receivedNow.toFixed(2)}
                  </Text>
                </div>
                <div className="flex items-center justify-between">
                  <Text type="secondary">Added to due</Text>
                  <Text>
                    {currencyIcon}
                    {dueAmount.toFixed(2)}
                  </Text>
                </div>
                {customerMatch === "existing" && previousDue > 0.01 && (
                  <>
                    <div className="flex items-center justify-between">
                      <Text type="secondary">Previous due</Text>
                      <Text>
                        {currencyIcon}
                        {previousDue.toFixed(2)}
                      </Text>
                    </div>
                    <div className="flex items-center justify-between border-t border-dashed border-border pt-1.5">
                      <Text strong>Total due</Text>
                      <Text strong type="danger">
                        {currencyIcon}
                        {(previousDue + dueAmount).toFixed(2)}
                      </Text>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          <Button
            type="primary"
            size="large"
            block
            disabled={!canCompleteSale}
            loading={submitting}
            onClick={handleCompleteSale}
          >
            Complete Sale · {currencyIcon}
            {total.toFixed(2)}
          </Button>
        </div>
      </div>

      {/* Phones: the total stays in reach; tapping it opens the sale as a bottom sheet. */}
      {cart.length > 0 && !sheetOpen && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          // Above the dashboard-wide "Back to Top" button (zIndex 9999, see dashboard/layout.tsx).
          style={{ zIndex: 10000, bottom: "calc(12px + env(safe-area-inset-bottom))" }}
          className="lg:hidden fixed inset-x-3 flex items-center justify-between gap-3 rounded-2xl bg-indigo-500 px-4 py-3 text-left text-white shadow-lg active:scale-[0.99]"
        >
          <span className="flex items-center gap-2.5">
            <span className="grid h-8 min-w-8 place-items-center rounded-lg bg-white/20 px-1 text-sm font-bold">
              {n(cartUnitsTotal)}
            </span>
            <span>
              <span className="block text-[11px] opacity-80">{t.admin.qsViewSale}</span>
              <span className="text-base font-bold">
                {currencyIcon}
                {n(total.toFixed(2))}
              </span>
            </span>
          </span>
          <span className="font-bold">{t.admin.qsCheckout} ›</span>
        </button>
      )}

      {bundleChoiceModal}
      <VariantPickerModal
        open={!!variantPickerProduct}
        product={variantPickerProduct}
        currencyIcon={currencyIcon}
        onClose={() => setVariantPickerProduct(null)}
        onConfirm={(variant, qty) => {
          if (variantPickerProduct) addToCart(variantPickerProduct, variant, qty);
          setVariantPickerProduct(null);
        }}
      />

      <ScanToAddModal
        open={scanOpen}
        paused={!!variantPickerProduct}
        onClose={() => setScanOpen(false)}
        onCodeScanned={handleBarcodeScanned}
      />

      <ExchangeFinder
        open={finderOpen}
        branchId={saleBranchId}
        onClose={() => setFinderOpen(false)}
        onSelect={(orderNumber) => {
          setFinderOpen(false);
          setExchangeNumber(orderNumber);
        }}
      />
      <ExchangeDrawer orderNumber={exchangeNumber} onClose={() => setExchangeNumber(null)} onSaved={fetchProducts} />

      <ReceiptPreviewModal
        open={receiptPreviewOpen}
        pdfBlob={receiptPdfBlob}
        customerCopyBlob={customerCopyBlob}
        shopCopyBlob={shopCopyBlob}
        fileName={receiptFileName}
        orderId={receiptOrderId}
        onClose={() => setReceiptPreviewOpen(false)}
      />
    </div>
  );
}

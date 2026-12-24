/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { storeBase, storeHome } from "@/lib/utils/storePath";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import useCartStore from "@/lib/store/cartStore";
import { getClientProductBySlug } from "@/lib/queries/products/getClientProductBySlug";
import { getStorefrontBrands } from "@/lib/queries/brands/getStorefrontBrands";
import type { StorefrontBrand } from "@/lib/types/brand";
import { getStoreIdBySlug } from "@/lib/queries/stores/getStoreIdBySlug";
import { getStoreSettings } from "@/lib/queries/stores/getStoreSettings";
import { getProductRatingSummary } from "@/lib/queries/reviews/getProductRatingSummary";
import { getProductSoldCount } from "@/lib/queries/products/getProductSoldCount";
import { getStoreRatingSummary } from "@/lib/queries/storeReviews/getStoreRatingSummary";
import { ReviewsSection } from "@/app/components/products/reviews/ReviewsSection";
import { RelatedProducts } from "@/app/components/products/singleProduct/RelatedProducts";
import { getProductCategoryIds } from "@/lib/queries/products/getProductCategoryIds";
import { StoreReviewsSection } from "@/app/components/store/reviews/StoreReviewsSection";
import ProductImage from "@/app/components/products/singleProduct/ProductImage";
import ProductPrice from "@/app/components/products/singleProduct/ProductPrice";
import { FlameIcon } from "@/app/components/products/singleProduct/FlameIcon";
import AddToCartButton from "@/app/components/products/singleProduct/AddToCartButton";
import BuyNowButton from "@/app/components/products/singleProduct/BuyNowButton";
import { m, AnimatePresence } from "framer-motion";
import { AddToCartType } from "@/lib/schema/checkoutSchema";
import { fbq, FbEvent } from "@/lib/utils/fbPixel";
import { ProductPageSkeleton } from "../../../components/skeletons/ProductPageSkeleton";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { StoreSettings } from "@/lib/types/store/store";
import { getEffectivePrice } from "@/lib/utils/getEffectivePrice";
import { getAutoApplyCoupons } from "@/lib/queries/coupons/getAutoApplyCoupons";
import { computeCouponDiscount } from "@/lib/utils/couponDiscount";
import type { Coupon } from "@/lib/types/coupon";
import {
  Minus,
  Plus,
  Truck,
  RefreshCw,
  ShieldCheck,
  ChevronDown,
  Star,
} from "lucide-react";

interface ApiProduct {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description?: string;
  short_description?: string;
  base_price: number;
  discounted_price: number | null;
  discount_amount?: number;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
  free_delivery?: boolean;
  categories: { id: string; name: string; slug?: string | null } | null;
  product_images: Array<{ id: string; image_url: string; is_primary: boolean }>;
  product_inventory: Array<{
    quantity_available: number;
    quantity_reserved: number;
  }>;
  product_type?: "simple" | "bundle";
  component_value?: number;
  bundle_items?: Array<{
    id: string;
    quantity_needed: number;
    option_group_id: string | null;
    option_group_label: string | null;
    component?: {
      id: string;
      name: string;
      primary_image?: { image_url: string } | null;
      available_stock?: number;
    };
  }>;
  product_variants: Array<{
    primary_image: any;
    id: string;
    sku: string;
    variant_name: string;
    base_price: number;
    discounted_price: number | null;
    discount_amount?: number;
    sale_starts_at?: string | null;
    sale_ends_at?: string | null;
    color: string | null;
    attributes?: Record<string, any>;
    product_inventory: Array<{
      quantity_available: number;
      quantity_reserved: number;
    }>;
    product_images: Array<{
      id: string;
      image_url: string;
      is_primary: boolean;
    }>;
  }>;
}

// ─── Breadcrumb ───────────────────────────────────────────────────────────────
const Breadcrumb = ({
  store,
  category,
  name,
}: {
  store: string;
  category: string;
  name: string;
}) => (
  <nav className="hidden md:flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500 font-medium">
    <a
      href={storeHome(store)}
      className="hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
    >
      Shop
    </a>
    <span>/</span>
    <span className="text-gray-500 dark:text-gray-400">{category}</span>
    <span>/</span>
    <span className="text-gray-900 dark:text-gray-100 truncate max-w-45">
      {name}
    </span>
  </nav>
);

// ─── Stars ────────────────────────────────────────────────────────────────────
const Stars = ({
  rating = 5,
  count = 128,
}: {
  rating?: number;
  count?: number;
}) => (
  <div className="flex items-center gap-1.5">
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`w-3.5 h-3.5 ${
            i < Math.floor(rating)
              ? "fill-amber-400 text-amber-400"
              : "fill-gray-200 text-gray-200 dark:fill-gray-700 dark:text-gray-700"
          }`}
        />
      ))}
    </div>
    <span className="text-xs text-gray-400 dark:text-gray-500 font-medium">
      ({count})
    </span>
  </div>
);

// ─── Accordion ────────────────────────────────────────────────────────────────
const DescAccordion = ({
  title,
  children,
  open,
  onToggle,
}: {
  title: string;
  children: React.ReactNode;
  open: boolean;
  onToggle: () => void;
}) => {
  return (
    <div className="border-b border-gray-100 dark:border-gray-800">
      <button
        onClick={onToggle}
        className="w-full flex cursor-pointer items-center justify-between py-4 text-left"
      >
        <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-100 tracking-wide">
          {title}
        </span>
        <m.div
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="w-4 h-4 text-gray-400 dark:text-gray-500" />
        </m.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="pb-5 text-[13px] text-gray-500 dark:text-gray-400 leading-relaxed">
              {children}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ─── Trust Badge ──────────────────────────────────────────────────────────────
const TrustBadge = ({
  icon,
  title,
  sub,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
}) => (
  <div className="flex flex-col items-center gap-2 text-center">
    <div className="w-9 h-9 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 dark:text-gray-400">
      {icon}
    </div>
    <div>
      <p className="text-[12px] font-semibold text-gray-900 dark:text-gray-100">
        {title}
      </p>
      <p className="text-[11px] text-gray-400 dark:text-gray-500">{sub}</p>
    </div>
  </div>
);

// ─── Description renderer ─────────────────────────────────────────────────────
const richDescriptionClasses =
  "prose prose-sm prose-gray dark:prose-invert max-w-none " +
  "[&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-3 [&_h2]:mb-1.5 " +
  "[&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-2.5 [&_h3]:mb-1.5 " +
  "[&_p]:my-2 [&_ul]:my-2 [&_ul]:pl-5 [&_ul]:list-disc [&_ol]:my-2 [&_ol]:pl-5 [&_ol]:list-decimal [&_li]:my-1 " +
  "[&_table]:w-full [&_table]:border-collapse [&_th]:border [&_td]:border [&_th]:border-gray-300 [&_td]:border-gray-300 dark:[&_th]:border-gray-600 dark:[&_td]:border-gray-600 [&_th]:bg-gray-100 dark:[&_th]:bg-gray-800 [&_th]:px-3 [&_td]:px-3 [&_th]:py-2 [&_td]:py-2 [&_th]:text-left [&_td_p]:my-0 [&_th_p]:my-0 " +
  "[&_a]:text-blue-600 dark:[&_a]:text-blue-400 [&_a]:underline";

function renderDescription(description: string): React.ReactNode[] {
  // Descriptions written with the rich text editor are stored as HTML
  // (sanitized server-side before save); older products were saved as plain
  // text with a "•" bullet / ALL-CAPS heading convention, parsed below —
  // detect which shape this one is so old products keep rendering exactly
  // as they always have.
  if (/^\s*</.test(description)) {
    return [
      <div
        key="html"
        className={richDescriptionClasses}
        dangerouslySetInnerHTML={{ __html: description }}
      />,
    ];
  }

  const lines = description.split("\n");
  const els: React.ReactNode[] = [];
  let list: string[] = [];

  const fl = (key: string) => {
    if (list.length) {
      els.push(
        <ul key={key} className="ml-1 space-y-1.5">
          {list.map((it, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-600 shrink-0" />
              {it}
            </li>
          ))}
        </ul>,
      );
      list = [];
    }
  };

  lines.forEach((line, idx) => {
    const t = line.trim();
    if (!t) {
      fl(`ul-${idx}`);
      els.push(<div key={`sp-${idx}`} className="h-1" />);
      return;
    }
    if (t.startsWith("•")) {
      list.push(t.slice(1).trim());
      return;
    }
    // Only treat as heading if ALL-CAPS and contains at least one Latin uppercase letter
    if (t === t.toUpperCase() && /[A-Z]/.test(t) && t.length > 2) {
      fl(`ul-${idx}`);
      els.push(
        <p
          key={`h-${idx}`}
          className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-700 dark:text-gray-300 pt-2"
        >
          {t}
        </p>,
      );
      return;
    }
    fl(`ul-${idx}`);
    els.push(<p key={`p-${idx}`}>{t}</p>);
  });
  fl("ul-end");
  return els;
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function ProductPage() {
  const params = useParams();
  const store_slug = params.store_slug as string;
  const product_slug = params.slug as string;

  const [product, setProduct] = useState<ApiProduct | null>(null);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [selectedVariant, setSelectedVariant] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [addedSuccess, setAddedSuccess] = useState(false);
  const [isBuyingNow, setIsBuyingNow] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [showMaxErr, setShowMaxErr] = useState(false);
  const [selectedBundleOptions, setSelectedBundleOptions] = useState<
    Record<string, string>
  >({});
  const [ratingSummary, setRatingSummary] = useState({ average: 0, total: 0 });
  const [soldCount, setSoldCount] = useState(0);
  const [brand, setBrand] = useState<StorefrontBrand | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [autoCoupons, setAutoCoupons] = useState<Coupon[]>([]);
  // Every category of this product, to match coupons limited to categories (the product's main category until loaded).
  const [categoryIds, setCategoryIds] = useState<string[] | null>(null);
  const [storeRatingSummary, setStoreRatingSummary] = useState({ average: 0, total: 0 });
  const [descExpanded, setDescExpanded] = useState(false);
  const [descOverflows, setDescOverflows] = useState(false);
  // Exclusive accordion — only one of description/productDetails/pricing
  // open at a time, opening one collapses whichever else was open.
  const [openAccordion, setOpenAccordion] = useState<
    "description" | "productDetails" | "pricing" | null
  >("description");
  const inputRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLDivElement>(null);

  const { icon: currencyIcon, loading: currencyLoading } =
    useUserCurrencyIcon();
  const addToCart = useCartStore((s) => s.addToCart);
  const { success: toastSuccess, error: toastError } = useSheiNotification();
  const router = useRouter();
  const t = useTranslation();
  const n = useLocalNum();
  const curr = currencyLoading ? "৳" : (currencyIcon ?? "৳");

  // ── Derived ────────────────────────────────────────────────────────────────
  const selectedVariantData =
    product?.product_variants?.find((v) => v.id === selectedVariant) ?? null;

  const originalPrice = selectedVariantData
    ? selectedVariantData.base_price
    : product?.base_price || 0;
  const effective = selectedVariantData
    ? getEffectivePrice({
        base_price: selectedVariantData.base_price,
        discounted_price: selectedVariantData.discounted_price,
        sale_starts_at: selectedVariantData.sale_starts_at,
        sale_ends_at: selectedVariantData.sale_ends_at,
      })
    : getEffectivePrice({
        base_price: product?.base_price || 0,
        discounted_price: product?.discounted_price,
        sale_starts_at: product?.sale_starts_at,
        sale_ends_at: product?.sale_ends_at,
      });
  const displayPrice = effective.price;
  const discount =
    displayPrice < originalPrice && originalPrice > 0
      ? Math.round(((originalPrice - displayPrice) / originalPrice) * 100)
      : 0;

  const availableStock =
    selectedVariantData !== null
      ? (selectedVariantData.product_inventory?.[0]?.quantity_available ?? 0)
      : (product?.product_inventory?.[0]?.quantity_available ?? 0);

  // Only this line's quantity: subscribing to the whole cart re-rendered
  // this entire page on any cart change.
  const cartQty = useCartStore((s) => {
    if (!product) return 0;
    return (
      s.cart.find(
        (i) =>
          i.productId === product.id &&
          i.variantId === (selectedVariantData?.id ?? null) &&
          i.storeSlug === store_slug,
      )?.quantity ?? 0
    );
  });

  const remaining = Math.max(0, availableStock - cartQty);
  const isOutOfStock = remaining <= 0;
  const stockStatus =
    availableStock <= 0
      ? "out"
      : remaining === 0
        ? "maxed"
        : availableStock <= 10
          ? "low"
          : "in";
  // Bundle choice groups: rows sharing an option_group_id are alternatives
  // for one slot, the customer must pick exactly one before checkout.
  const bundleFixedItems =
    product?.bundle_items?.filter((item) => !item.option_group_id) ?? [];
  const bundleGroups = (() => {
    if (!product?.bundle_items) return [];
    const map = new Map<string, NonNullable<typeof product.bundle_items>>();
    for (const item of product.bundle_items) {
      if (!item.option_group_id) continue;
      const arr = map.get(item.option_group_id) ?? [];
      arr.push(item);
      map.set(item.option_group_id, arr);
    }
    return [...map.entries()].map(([groupId, options]) => ({
      groupId,
      label: options[0].option_group_label || "Choose one",
      options,
    }));
  })();
  const bundleSelectionIncomplete =
    product?.product_type === "bundle" &&
    bundleGroups.some((g) => !selectedBundleOptions[g.groupId]);

  const hasLowStockVariant = product?.product_variants?.some(
    (v) =>
      (v.product_inventory?.[0]?.quantity_available ?? 0) > 0 &&
      (v.product_inventory?.[0]?.quantity_available ?? 0) <= 10,
  );

  // ── Trust badge visibility ─────────────────────────────────────────────────
  const showFreeDelivery =
    !!storeSettings?.free_shipping_threshold &&
    storeSettings.free_shipping_threshold > 0;

  const showEasyReturns =
    !!storeSettings?.return_policy_days && storeSettings.return_policy_days > 0;

  const showNoReturn =
    storeSettings !== null &&
    (storeSettings.return_policy_days === 0 ||
      storeSettings.return_policy_days === null);

  const trustBadgeCount =
    1 + (showFreeDelivery ? 1 : 0) + (showEasyReturns || showNoReturn ? 1 : 0);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        if (!product_slug) return;

        const [productData, storeId] = await Promise.all([
          getClientProductBySlug(product_slug),
          getStoreIdBySlug(store_slug),
        ]);

        // Starts the moment the product id is known and runs alongside the
        // store-settings fetch below, so the sold count lands with everything
        // else instead of popping in after the page has painted.
        const soldCountPromise: Promise<number> = productData
          ? getProductSoldCount(productData.id).catch(() => 0)
          : Promise.resolve(0);
        const ratingPromise: Promise<{ average: number; total: number }> = productData
          ? getProductRatingSummary(productData.id).catch(() => ({ average: 0, total: 0 }))
          : Promise.resolve({ average: 0, total: 0 });

        let localSettings = null;
        if (storeId) {
          setStoreId(storeId);
          localSettings = await getStoreSettings(storeId);
          setStoreSettings(localSettings);
          getStoreRatingSummary(storeId).then(setStoreRatingSummary);
        }

        if (!productData) {
          setProduct(null);
          return;
        }

        // Empty unless the store's plan has brands, so this shows nothing for
        // stores without the feature. Never blocks or breaks the product page.
        const brandPromise: Promise<StorefrontBrand | null> = productData.brand_id
          ? getStorefrontBrands(store_slug)
              .then((list) => list.find((b) => b.id === productData.brand_id) ?? null)
              .catch(() => null)
          : Promise.resolve(null);

        const [soldTotal, ratingTotals, productBrand] = await Promise.all([soldCountPromise, ratingPromise, brandPromise]);
        setBrand(productBrand);
        setSoldCount(soldTotal);
        setRatingSummary(ratingTotals);

        const fixed = {
          ...productData,
          categories: Array.isArray(productData.categories)
            ? (productData.categories[0] ?? null)
            : productData.categories,
          product_variants: (productData.product_variants ?? []).map(
            (v: any) => ({
              ...v,
              primary_image:
                v.product_images?.find((i: any) => i.is_primary) ?? null,
            }),
          ),
        };
        setProduct(fixed as ApiProduct);
        setSelectedBundleOptions({});
        let initialVariantId: string | null = null;
        if (fixed.product_variants?.length > 0) {
          const first = fixed.product_variants.find(
            (v: any) => (v.product_inventory?.[0]?.quantity_available ?? 0) > 0,
          );
          initialVariantId = first?.id ?? fixed.product_variants[0].id;
          setSelectedVariant(initialVariantId);
        }

        fbq(FbEvent.VIEW_CONTENT, {
          // Use the variant ID (matching the catalog feed's g:id) when this
          // product has variants, so Facebook can match this event to the
          // correct catalog item for dynamic retargeting ads.
          content_ids: [initialVariantId ?? fixed.id],
          content_name: fixed.name,
          content_type: "product",
          content_category: fixed.categories?.name ?? undefined,
          brand: productBrand?.name ?? undefined,
          value: fixed.discounted_price ?? fixed.base_price,
          currency: localSettings?.currency ?? "BDT",
        }, store_slug);
      } catch (e) {
        console.error(e);
        setProduct(null);
      } finally {
        setLoading(false);
      }
    }
    if (product_slug) fetchData();
  }, [product_slug, store_slug]);

  // Auto-apply coupons for the "price with coupon" line under the price.
  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    getAutoApplyCoupons(storeId)
      .then((list) => {
        if (!cancelled) setAutoCoupons(list);
      })
      .catch(() => {
        /* preview only — the price line just doesn't show */
      });
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  useEffect(() => {
    if (!product?.id) return;
    let cancelled = false;
    getProductCategoryIds([product.id]).then((map) => {
      const ids = map.get(product.id);
      if (!cancelled && ids && ids.length > 0) setCategoryIds(ids);
    });
    return () => {
      cancelled = true;
    };
  }, [product?.id]);

  // Cap the open-by-default description at a fixed height with a
  // "Read more" toggle — only for descriptions that actually overflow it,
  // so a typical short/medium description shows in full with no extra click.
  //
  // Measured in a ResizeObserver, not straight in the effect: reading
  // scrollHeight right after the page mounts forced a synchronous layout of
  // the whole freshly rendered page (~280ms at 4x CPU throttle). The observer
  // reports after the browser's own layout pass. One-shot, as before — once
  // expanded, the box no longer overflows and must keep its toggle.
  useEffect(() => {
    setDescExpanded(false);
    const el = descRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setDescOverflows(el.scrollHeight > el.clientHeight + 1);
      ro.disconnect();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [product?.description]);

  useEffect(() => {
    if (showMaxErr) {
      const t = setTimeout(() => setShowMaxErr(false), 3000);
      return () => clearTimeout(t);
    }
  }, [showMaxErr]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleAddToCart = async () => {
    if (!product || isOutOfStock || quantity > remaining) return;
    if (bundleSelectionIncomplete) {
      toastError("Please choose your options for this bundle");
      return;
    }
    setIsAdding(true);
    try {
      addToCart({
        productId: product.id,
        storeSlug: store_slug,
        quantity,
        variantId: selectedVariantData?.id ?? null,
        bundleSelections:
          product.product_type === "bundle" && bundleGroups.length > 0
            ? selectedBundleOptions
            : null,
      } as AddToCartType);
      fbq(FbEvent.ADD_TO_CART, {
        // Variant ID when selected, matching the catalog feed's g:id.
        content_ids: [selectedVariantData?.id ?? product.id],
        content_name: product.name,
        content_type: "product",
        content_category: product.categories?.name ?? undefined,
        brand: brand?.name ?? undefined,
        value: displayPrice * quantity,
        currency: storeSettings?.currency ?? "BDT",
        num_items: quantity,
      }, store_slug);
      toastSuccess(`${product.name} ${t.cart.addedSuccess}`);
      setAddedSuccess(true);
      setTimeout(() => setAddedSuccess(false), 2200);
      setQuantity(1);
    } catch {
      toastError(t.cart.addFailed);
    } finally {
      setIsAdding(false);
    }
  };

  const handleBuyNow = async () => {
    if (!product || isOutOfStock || quantity > remaining) return;
    if (bundleSelectionIncomplete) {
      toastError("Please choose your options for this bundle");
      return;
    }
    setIsBuyingNow(true);
    try {
      addToCart({
        productId: product.id,
        storeSlug: store_slug,
        quantity,
        variantId: selectedVariantData?.id ?? null,
        bundleSelections:
          product.product_type === "bundle" && bundleGroups.length > 0
            ? selectedBundleOptions
            : null,
      } as AddToCartType);
      fbq(FbEvent.ADD_TO_CART, {
        // Variant ID when selected, matching the catalog feed's g:id.
        content_ids: [selectedVariantData?.id ?? product.id],
        content_name: product.name,
        content_type: "product",
        content_category: product.categories?.name ?? undefined,
        brand: brand?.name ?? undefined,
        value: displayPrice * quantity,
        currency: storeSettings?.currency ?? "BDT",
        num_items: quantity,
      }, store_slug);
      router.push(`${storeBase(store_slug)}/checkout`);
    } catch {
      toastError(t.cart.checkoutFailed);
      setIsBuyingNow(false);
    }
  };

  const handleIncrement = () => {
    if (quantity < remaining) setQuantity((q) => q + 1);
    else {
      setShowMaxErr(true);
      toastError(t.product.maxQtyReached);
    }
  };
  const handleDecrement = () => quantity > 1 && setQuantity((q) => q - 1);
  const handleInputBlur = () => {
    let v = parseInt(inputValue, 10);
    if (isNaN(v) || v < 1) v = 1;
    if (v > remaining) {
      v = remaining;
      setShowMaxErr(true);
    }
    setQuantity(v);
    setInputValue("");
    setIsEditing(false);
  };

  // ── Guards ─────────────────────────────────────────────────────────────────
  if (loading) return <ProductPageSkeleton />;
  if (!product)
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
        <p className="text-gray-500 dark:text-gray-400 text-sm">
          {t.product.productNotFound}
        </p>
        <a
          href={`${storeBase(store_slug)}/shop`}
          className="text-xs font-semibold text-gray-900 dark:text-gray-100 underline underline-offset-4"
        >
          {t.product.backToShop}
        </a>
      </div>
    );

  const images = product.product_images.map((i) => i.image_url).filter(Boolean);
  const hasVariants = (product.product_variants?.length ?? 0) > 0;
  const totalPrice = displayPrice * quantity;

  // Best auto-apply coupon on a single unit. Coupons whose minimum order the
  // unit price doesn't meet still show (with an "on orders over" note) so the
  // customer knows the offer exists; ones that do meet it win over those.
  const couponPreview = autoCoupons
    .map((c) => ({
      code: c.code,
      finalPrice: displayPrice - computeCouponDiscount(c, displayPrice, categoryIds ?? (product.categories?.id ? [product.categories.id] : [])),
      minOrder: c.min_order_amount !== null && displayPrice < c.min_order_amount ? c.min_order_amount : null,
    }))
    .filter((p) => p.finalPrice < displayPrice)
    .sort((a, b) => Number(a.minOrder !== null) - Number(b.minOrder !== null) || a.finalPrice - b.finalPrice)[0];

  return (
    <div className="min-h-screen bg-background transition-colors duration-200">
      {/* Top bar */}
      <div className="sticky top-0 z-40 bg-background/95 backdrop-blur-sm border-b border-gray-100 dark:border-gray-800 transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-end gap-4">
          <Breadcrumb
            store={store_slug}
            category={product.categories?.name ?? "Products"}
            name={product.name}
          />
        </div>
      </div>

      {/* Main */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_460px] gap-8 lg:gap-12 lg:items-start">
          {/* LEFT — image */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="lg:sticky lg:top-18"
          >
            <ProductImage
              images={images}
              alt={product.name}
              basePrice={selectedVariantData?.base_price ?? product.base_price}
              discountedPrice={
                selectedVariantData?.discounted_price ??
                product.discounted_price
              }
            />
          </m.div>

          {/* RIGHT — info card */}
          <m.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="bg-card rounded-2xl shadow-[0_1px_6px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_12px_rgba(0,0,0,0.4)] p-6 md:p-8 transition-colors duration-200"
          >
            {/* Category + stars */}
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400 dark:text-gray-500">
                {product.categories?.name ?? "Product"}
              </span>
              <Stars rating={ratingSummary.average} count={ratingSummary.total} />
            </div>

            {/* Name */}
            <h1 className="text-[26px] sm:text-[28px] font-bold text-gray-900 dark:text-gray-50 leading-[1.2] tracking-[-0.02em] mb-3">
              {product.name}
            </h1>

            {/* Brand (plan feature "brands") — links to the shop filtered by it */}
            {brand && (
              <Link
                href={`${storeBase(store_slug)}/shop?brand=${encodeURIComponent(brand.slug)}`}
                className="mb-3 inline-flex items-center gap-2 rounded-full border border-gray-200 dark:border-gray-700 px-3 py-1 text-[12px] font-semibold text-gray-600 dark:text-gray-300 hover:border-primary transition-colors"
              >
                {brand.logo_url && (
                  <span className="relative h-5 w-5 shrink-0">
                    <Image src={brand.logo_url} alt="" fill className="object-contain" sizes="20px" />
                  </span>
                )}
                {brand.name}
              </Link>
            )}

            {/* Price */}
            <div className="mb-4">
              <ProductPrice
                price={displayPrice}
                originalPrice={originalPrice}
                freeDelivery={product.free_delivery}
              />
              {couponPreview && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] font-semibold text-primary">
                  <span>
                    {t.product.couponPriceLabel}:{" "}
                    <span className="text-base font-extrabold">
                      {curr}
                      {n(Math.round(couponPreview.finalPrice).toFixed(2))}
                    </span>
                    {couponPreview.minOrder !== null && (
                      <span className="font-medium text-muted-foreground">
                        {" "}
                        {t.product.couponOnOrdersOver} {curr}
                        {n(couponPreview.minOrder)}
                      </span>
                    )}
                  </span>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                    {couponPreview.code}
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {t.product.couponAutoApplied}
                  </span>
                </p>
              )}
              {product.product_type === "bundle" &&
                (product.component_value ?? 0) > displayPrice && (
                  <p className="mt-1.5 text-[13px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Worth {curr}
                    {n(product.component_value!.toFixed(2))} bought separately — save {curr}
                    {n((product.component_value! - displayPrice).toFixed(2))}
                  </p>
                )}
            </div>

            {/* Short desc */}
            {product.short_description && (
              <p className="text-[13.5px] text-gray-500 dark:text-gray-400 leading-relaxed mb-5">
                {product.short_description}
              </p>
            )}

            <div className="border-t border-gray-100 dark:border-gray-800 mb-5" />

            {/* Bundle contents — fixed items */}
            {product.product_type === "bundle" && bundleFixedItems.length > 0 && (
              <div className="mb-5">
                <span className="mb-3 block text-[11px] font-bold uppercase tracking-[0.14em] text-gray-700 dark:text-gray-300">
                  This bundle includes
                </span>
                <ul className="space-y-2">
                  {bundleFixedItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 px-3 py-2"
                    >
                      {item.component?.primary_image?.image_url ? (
                        <Image
                          src={item.component.primary_image.image_url}
                          alt={item.component?.name ?? ""}
                          width={32}
                          height={32}
                          className="h-8 w-8 rounded-lg object-cover"
                        />
                      ) : (
                        <span className="h-8 w-8 rounded-lg bg-gray-200 dark:bg-gray-700" />
                      )}
                      <span className="text-[13px] font-medium text-gray-700 dark:text-gray-200">
                        {item.quantity_needed}× {item.component?.name ?? "Product"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Bundle contents — choice groups: customer picks one alternative per slot */}
            {product.product_type === "bundle" &&
              bundleGroups.map((group) => (
                <div key={group.groupId} className="mb-5">
                  <span className="mb-3 block text-[11px] font-bold uppercase tracking-[0.14em] text-gray-700 dark:text-gray-300">
                    {group.label}
                  </span>
                  <div className="space-y-2">
                    {group.options.map((option) => {
                      const outOfStock = (option.component?.available_stock ?? 0) <= 0;
                      const isSelected =
                        selectedBundleOptions[group.groupId] === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() =>
                            setSelectedBundleOptions((prev) => ({
                              ...prev,
                              [group.groupId]: option.id,
                            }))
                          }
                          className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors ${
                            isSelected
                              ? "border-gray-900 dark:border-gray-100 bg-gray-50 dark:bg-gray-800/50"
                              : "border-gray-100 dark:border-gray-800"
                          } ${outOfStock ? "opacity-50 cursor-not-allowed" : "hover:border-gray-300 dark:hover:border-gray-600"}`}
                        >
                          {option.component?.primary_image?.image_url ? (
                            <Image
                              src={option.component.primary_image.image_url}
                              alt={option.component?.name ?? ""}
                              width={32}
                              height={32}
                              className="h-8 w-8 rounded-lg object-cover"
                            />
                          ) : (
                            <span className="h-8 w-8 rounded-lg bg-gray-200 dark:bg-gray-700" />
                          )}
                          <span className="flex-1 text-[13px] font-medium text-gray-700 dark:text-gray-200">
                            {option.quantity_needed}× {option.component?.name ?? "Product"}
                          </span>
                          {outOfStock && (
                            <span className="text-[11px] font-semibold text-gray-400">
                              Out of stock
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

            {/* Variants */}
            {hasVariants && (
              <div className="mb-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-700 dark:text-gray-300">
                    {t.product.size}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.product_variants.map((v) => {
                    const inStock =
                      (v.product_inventory?.[0]?.quantity_available ?? 0) > 0;
                    const isLow =
                      inStock &&
                      (v.product_inventory?.[0]?.quantity_available ?? 0) <= 10;
                    const isSelected = selectedVariant === v.id;
                    return (
                      <button
                        key={v.id}
                        onClick={() => {
                          if (!inStock) {
                            toastError(t.product.outOfStock);
                            return;
                          }
                          setSelectedVariant(v.id);
                          setQuantity(1);
                          setInputValue("");
                          setIsEditing(false);
                        }}
                        disabled={!inStock}
                        className={[
                          "relative px-4 py-2.5 rounded-xl text-[13px] font-semibold transition-all duration-200",
                          isSelected
                            ? "bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 shadow-sm scale-[1.03]"
                            : inStock
                              ? "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-gray-900 dark:hover:border-gray-300"
                              : "bg-gray-50 dark:bg-gray-800/50 text-gray-300 dark:text-gray-600 border border-gray-100 dark:border-gray-800 cursor-not-allowed",
                        ].join(" ")}
                      >
                        {!inStock && (
                          <span
                            className="absolute inset-0 rounded-xl overflow-hidden pointer-events-none"
                            aria-hidden
                          >
                            <span
                              className="absolute inset-0"
                              style={{
                                backgroundImage:
                                  "repeating-linear-gradient(135deg,transparent,transparent 5px,rgba(0,0,0,0.06) 5px,rgba(0,0,0,0.06) 6px)",
                              }}
                            />
                          </span>
                        )}
                        <span className="relative">{v.variant_name}</span>
                        {isLow && !isSelected && (
                          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border-2 border-white dark:border-gray-900" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {hasLowStockVariant && (
                  <p className="mt-2.5 flex items-center gap-1.5 text-[12px] font-medium text-amber-600 dark:text-amber-500">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
                    {t.product.lowStockSizes}
                  </p>
                )}
              </div>
            )}

            {/* Qty + total */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-gray-700 dark:text-gray-300">
                  {t.product.qty}
                </span>
                <div className="flex items-center border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-gray-50 dark:bg-gray-800 h-10">
                  <button
                    onClick={handleDecrement}
                    disabled={quantity <= 1 || isOutOfStock}
                    className="w-10 h-10 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <div
                    className="w-10 h-10 flex items-center justify-center cursor-text"
                    onClick={() => {
                      if (!isOutOfStock) {
                        setIsEditing(true);
                        setInputValue(quantity.toString());
                        setTimeout(() => inputRef.current?.select(), 10);
                      }
                    }}
                  >
                    {isEditing ? (
                      <input
                        ref={inputRef}
                        type="text"
                        value={inputValue}
                        onChange={(e) =>
                          setInputValue(e.target.value.replace(/\D/g, ""))
                        }
                        onBlur={handleInputBlur}
                        onKeyDown={(e) =>
                          e.key === "Enter" && e.currentTarget.blur()
                        }
                        className="w-full h-full text-center bg-transparent text-[13px] font-bold focus:outline-none text-gray-900 dark:text-gray-100"
                        maxLength={3}
                      />
                    ) : (
                      <AnimatePresence mode="wait">
                        <m.span
                          key={quantity}
                          initial={{ y: -6, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: 6, opacity: 0 }}
                          transition={{ duration: 0.12 }}
                          className="text-[13px] font-bold text-gray-900 dark:text-gray-100"
                        >
                          {n(quantity)}
                        </m.span>
                      </AnimatePresence>
                    )}
                  </div>
                  <button
                    onClick={handleIncrement}
                    disabled={isOutOfStock || quantity >= remaining}
                    className="w-10 h-10 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                  {t.product.total}
                </p>
                <m.p
                  key={totalPrice}
                  initial={{ scale: 1.05 }}
                  animate={{ scale: 1 }}
                  className="text-[20px] font-extrabold text-gray-900 dark:text-gray-50 tracking-tight"
                >
                  {curr}
                  {n(totalPrice.toFixed(2))}
                </m.p>
              </div>
            </div>

            {/* Max qty error */}
            <AnimatePresence>
              {showMaxErr && (
                <m.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="text-[12px] text-rose-500 dark:text-rose-400 font-medium mb-2 overflow-hidden"
                >
                  {t.product.maxQtyReached}
                </m.p>
              )}
            </AnimatePresence>

            {/* Stock status (left) + sold count (right) */}
            <div className="mb-4 flex items-center justify-between gap-3">
              {stockStatus === "out" && (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-rose-600 dark:text-rose-400">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  {t.product.outOfStock}
                </span>
              )}
              {stockStatus === "maxed" && (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-blue-600 dark:text-blue-400">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  {t.product.maxInCart}
                </span>
              )}
              {stockStatus === "low" && (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-amber-600 dark:text-amber-400">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  {t.product.limitedStock}
                </span>
              )}
              {stockStatus === "in" && (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  {t.product.inStock}
                </span>
              )}
              {/* Sold pill uses the store owner's brand colour (and its auto-contrasted text colour) so it matches every theme; the flame sits on a white chip so its fire colours always read. */}
              {soldCount > 0 && (
                <span className="ml-auto inline-flex shrink-0 items-center gap-2 rounded-full bg-primary py-1 pl-1 pr-3.5 text-[13px] font-medium text-primary-foreground shadow-sm">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                    <FlameIcon className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="text-[14px] font-bold">{n(soldCount)}</span>{" "}
                    {t.product.sold}
                  </span>
                </span>
              )}
            </div>

            {/* CTA */}
            {bundleSelectionIncomplete && (
              <p className="mb-2 text-[12px] font-medium text-amber-600 dark:text-amber-400">
                {t.product.chooseOptionsPrompt}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <AddToCartButton
                onClick={handleAddToCart}
                isLoading={isAdding}
                showSuccess={addedSuccess}
                disabled={isOutOfStock || bundleSelectionIncomplete}
                disabledLabel={
                  !isOutOfStock && bundleSelectionIncomplete ? t.cart.selectOptions : undefined
                }
                isMaxInCart={stockStatus === "maxed"}
                currentCartQuantity={cartQty}
                className="sm:flex-1"
              />
              <BuyNowButton
                onClick={handleBuyNow}
                isLoading={isBuyingNow}
                disabled={isOutOfStock || bundleSelectionIncomplete}
                disabledLabel={
                  !isOutOfStock && bundleSelectionIncomplete ? t.cart.selectOptions : undefined
                }
                className="sm:flex-1"
              />
            </div>

            {/* Trust badges */}
            <div
              className={`mt-6 py-5 border-t border-b border-gray-100 dark:border-gray-800 grid gap-2 ${
                trustBadgeCount === 1
                  ? "grid-cols-1"
                  : trustBadgeCount === 2
                    ? "grid-cols-2"
                    : "grid-cols-3"
              }`}
            >
              {showFreeDelivery && (
                <TrustBadge
                  icon={<Truck className="w-4 h-4" />}
                  title={t.product.freeDelivery}
                  sub={`${t.product.ordersOver} ${curr}${n(storeSettings!.free_shipping_threshold!)}`}
                />
              )}
              {showEasyReturns && (
                <TrustBadge
                  icon={<RefreshCw className="w-4 h-4" />}
                  title={t.product.easyReturns}
                  sub={`${t.product.within} ${n(storeSettings!.return_policy_days!)} ${storeSettings!.return_policy_days! > 1 ? t.product.days : t.product.day}`}
                />
              )}
              {showNoReturn && (
                <TrustBadge
                  icon={<RefreshCw className="w-4 h-4" />}
                  title={t.product.noReturns}
                  sub={t.product.allSalesFinal}
                />
              )}
              <TrustBadge
                icon={<ShieldCheck className="w-4 h-4" />}
                title={t.product.securePayment}
                sub={t.product.hundredProtected}
              />
            </div>

            {/* SKU */}
            <p className="mt-3 text-[11px] text-gray-300 dark:text-gray-700 text-right font-medium">
              SKU: {selectedVariantData?.sku ?? product.sku}
            </p>

            {/* Accordions */}
            <div className="mt-4">
              <DescAccordion
                title={t.product.description}
                open={openAccordion === "description"}
                onToggle={() =>
                  setOpenAccordion((v) => (v === "description" ? null : "description"))
                }
              >
                <div className="relative">
                  <div
                    ref={descRef}
                    className={`space-y-2.5 ${descExpanded ? "" : "max-h-65 overflow-hidden"}`}
                  >
                    {product.description ? (
                      renderDescription(product.description)
                    ) : (
                      <p className="text-gray-400 dark:text-gray-600">
                        {t.product.noDescription}
                      </p>
                    )}
                  </div>
                  {!descExpanded && descOverflows && (
                    <div className="absolute bottom-0 inset-x-0 h-10 bg-linear-to-t from-white dark:from-gray-900 to-transparent pointer-events-none" />
                  )}
                </div>
                {descOverflows && (
                  <button
                    type="button"
                    onClick={() => setDescExpanded((v) => !v)}
                    className="mt-2 cursor-pointer text-xs font-semibold text-gray-900 dark:text-gray-100 underline underline-offset-2"
                  >
                    {descExpanded ? t.product.showLess : t.product.readMore}
                  </button>
                )}
              </DescAccordion>

              <DescAccordion
                title={t.product.productDetails}
                open={openAccordion === "productDetails"}
                onToggle={() =>
                  setOpenAccordion((v) => (v === "productDetails" ? null : "productDetails"))
                }
              >
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                  {(
                    [
                      [t.product.category, product.categories?.name ?? "Uncategorized"],
                      ["SKU", selectedVariantData?.sku ?? product.sku],
                      ...(selectedVariantData
                        ? [
                            [t.product.variant, selectedVariantData.variant_name],
                            ...(selectedVariantData.attributes
                              ? Object.entries(
                                  selectedVariantData.attributes,
                                ).map(([k, v]) => [
                                  k.charAt(0).toUpperCase() +
                                    k.slice(1).replace(/_/g, " "),
                                  String(v),
                                ])
                              : []),
                          ]
                        : []),
                    ] as [string, string][]
                  ).map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-gray-400 dark:text-gray-500 font-medium">
                        {label}
                      </dt>
                      <dd className="text-gray-700 dark:text-gray-300 font-semibold">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </DescAccordion>

              {discount > 0 && (
                <DescAccordion
                  title={t.product.pricing}
                  open={openAccordion === "pricing"}
                  onToggle={() =>
                    setOpenAccordion((v) => (v === "pricing" ? null : "pricing"))
                  }
                >
                  <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                    <dt className="text-gray-400 dark:text-gray-500 font-medium">
                      {t.product.basePrice}
                    </dt>
                    <dd className="text-gray-700 dark:text-gray-300 font-semibold">
                      {curr}
                      {n(originalPrice.toFixed(2))}
                    </dd>
                    <dt className="text-gray-400 dark:text-gray-500 font-medium">
                      {t.product.salePrice}
                    </dt>
                    <dd className="text-emerald-600 dark:text-emerald-400 font-bold">
                      {curr}
                      {n(displayPrice.toFixed(2))}
                    </dd>
                    <dt className="text-gray-400 dark:text-gray-500 font-medium">
                      {t.product.youSave}
                    </dt>
                    <dd className="text-rose-500 dark:text-rose-400 font-bold">
                      {curr}
                      {n((originalPrice - displayPrice).toFixed(2))} ({n(discount)}%)
                    </dd>
                  </dl>
                </DescAccordion>
              )}
            </div>
          </m.div>
        </div>

        {product.categories?.slug && (
          <RelatedProducts
            storeSlug={store_slug}
            storeId={storeId}
            currentProductId={product.id}
            categorySlug={product.categories.slug}
          />
        )}

        <ReviewsSection
          productId={product.id}
          storeSlug={store_slug}
          average={ratingSummary.average}
          total={ratingSummary.total}
          onReviewSubmitted={() =>
            getProductRatingSummary(product.id).then(setRatingSummary)
          }
        />

        {storeId && (
          <StoreReviewsSection
            storeId={storeId}
            storeSlug={store_slug}
            average={storeRatingSummary.average}
            total={storeRatingSummary.total}
            onReviewSubmitted={() =>
              getStoreRatingSummary(storeId).then(setStoreRatingSummary)
            }
          />
        )}
      </div>
    </div>
  );
}

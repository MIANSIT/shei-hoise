/* eslint-disable @typescript-eslint/no-explicit-any */
// app/[store_slug]/checkout/page.tsx - SIMPLIFIED PHONE-ONLY CHECKOUT
"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { StoreLoadingSkeleton } from "../../components/skeletons/StoreLoadingSkeleton";
import { OrderCompleteSkeleton } from "../../components/skeletons/OrderCompleteSkeleton";
import UnifiedCheckoutLayout from "../../components/products/checkout/UnifiedCheckoutLayout";
import { useUnifiedCartData } from "@/lib/hook/useUnifiedCartData";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useCheckoutStore } from "@/lib/store/userInformationStore";
import useCartStore from "@/lib/store/cartStore";
import { useOrderProcess } from "@/lib/hook/useOrderProcess";
import { useSupabaseAuth } from "@/lib/hook/userCheckAuth";
import { supabase } from "@/lib/supabase";
import { getCustomerByPhone } from "@/lib/queries/customers/getCustomerByPhone";
import { getCustomerByAuthUserId } from "@/lib/queries/customers/getCustomerByEmail";
import { createCustomer } from "@/lib/queries/customers/createCustomer";
import { updateCheckoutCustomerProfile, createCheckoutCustomerProfile } from "@/lib/queries/customers/checkoutCustomerProfile";
import { AnimatePresence } from "framer-motion";
import AnimatedInvoice from "../../components/invoice/AnimatedInvoice";
import { StoreOrder, OrderItem } from "@/lib/types/order";
import { useInvoiceData } from "@/lib/hook/useInvoiceData";
import { CustomerCheckoutFormValues } from "@/lib/schema/checkoutSchema";
import { getStoreSettings } from "@/lib/queries/stores/getStoreSettings";
import { getStoreIdBySlug } from "@/lib/queries/stores/getStoreIdBySlug";
import { OrderStatus, PaymentStatus } from "@/lib/types/enums";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { fbq, FbEvent } from "@/lib/utils/fbPixel";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { validateCoupon } from "@/lib/queries/coupons/validateCoupon";
import { getAutoApplyCoupons } from "@/lib/queries/coupons/getAutoApplyCoupons";
import type { CouponValidationResult } from "@/lib/types/coupon";
import {
  isMembershipEnabled,
  previewStorefrontMemberDiscount,
  type StorefrontMemberPreview,
} from "@/lib/queries/membership/memberStorefront";
import { getCheckoutPaymentOptions } from "@/lib/queries/onlinePayment/settings";
import type { CheckoutPaymentOptions } from "@/lib/queries/onlinePayment/types";
import { PaymentMethodSelect, type PaymentChoice } from "../../components/storefront/payment/PaymentMethodSelect";
import { rememberPayment } from "@/lib/utils/pendingPayment";
import { recoverFromStaleDeploy } from "@/lib/utils/staleDeployRecovery";

export default function CheckoutPage() {
  const [isMounted, setIsMounted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedShipping, setSelectedShipping] = useState<string>("");
  const [shippingFee, setShippingFee] = useState<number>(0);
  const [taxAmount, setTaxAmount] = useState<number>(0);
  const [minOrderAmount, setMinOrderAmount] = useState<number>(0);
  const [showInvoice, setShowInvoice] = useState(false);
  const [invoiceData, setInvoiceData] = useState<StoreOrder | null>(null);
  const [taxLoaded, setTaxLoaded] = useState(false);
  const [storeCurrency, setStoreCurrency] = useState("BDT");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);
  // Member discount: for a signed-in member it applies on its own; anyone else types a
  // membership number, which only counts when it matches the phone number given below.
  // It replaces any coupon (only one applies).
  const [memberNumber, setMemberNumber] = useState("");
  const [appliedMemberNumber, setAppliedMemberNumber] = useState("");
  const [memberPreview, setMemberPreview] = useState<StorefrontMemberPreview | null>(null);
  const [memberValidating, setMemberValidating] = useState(false);
  const [memberMessage, setMemberMessage] = useState<string | null>(null);
  // Only stores whose plan includes memberships offer the box; everyone else's checkout is unchanged.
  const [membershipEnabled, setMembershipEnabled] = useState(false);
  const [payOptions, setPayOptions] = useState<CheckoutPaymentOptions | null>(null);
  const [payChoice, setPayChoice] = useState<PaymentChoice>({ method: "cod", part: "full" });
  const [openingPayment, setOpeningPayment] = useState(false);
  const { currency, loading: currencyLoading } = useUserCurrencyIcon();
  const params = useParams();
  const router = useRouter();
  const store_slug = params.store_slug as string;
  const t = useTranslation();
  const formatNum = useLocalNum();

  const notify = useSheiNotification();
  const { formData: checkoutFormData, clearFormData, clearAccountCreationFlags } = useCheckoutStore();
  const { clearStoreCart } = useCartStore();

  const {
    cartItems,
    calculations,
    loading: cartLoading,
    error: cartError,
    retry: retryCart,
  } = useUnifiedCartData({
    storeSlug: store_slug,
    useZustand: true,
  });

  const {
    storeData: invoiceStoreData,
    loading: storeLoading,
    error: storeError,
  } = useInvoiceData({
    storeSlug: store_slug,
  });

  const { processOrder, loading: orderLoading } = useOrderProcess(store_slug);

  const { session, loading: authLoading } = useSupabaseAuth();

  // Memoize user login state
  const isUserLoggedIn = useMemo(() => {
    return Boolean(session?.user);
  }, [session]);

  const isSubmitting = isProcessing || orderLoading;
  const isLoadingOverall = useMemo(() => {
    return cartLoading || authLoading || storeLoading || taxLoaded === false;
  }, [cartLoading, authLoading, storeLoading, taxLoaded]);

  // Use ref to track notification state
  const minOrderCheckComplete = useRef(false);

  // Fetch store settings (tax and min order amount)
  useEffect(() => {
    const fetchStoreSettings = async () => {
      try {
        const storeId = await getStoreIdBySlug(store_slug);
        if (storeId) {
          const storeSettings = await getStoreSettings(storeId);
          if (storeSettings) {
            // Set tax amount if > 0, otherwise set to 0
            const taxRate = storeSettings.tax_rate ?? 0;
            setTaxAmount(taxRate > 0 ? taxRate : 0);

            // Set min order amount
            const minAmount = storeSettings.min_order_amount ?? 0;
            setMinOrderAmount(minAmount);

            setStoreCurrency(storeSettings.currency ?? "BDT");
          } else {
            setTaxAmount(0);
            setMinOrderAmount(0);
          }
        } else {
          setTaxAmount(0);
          setMinOrderAmount(0);
        }
      } catch (error) {
        console.error("❌ Error fetching store settings:", error);
        setTaxAmount(0);
        setMinOrderAmount(0);
      } finally {
        setTaxLoaded(true);
      }
    };

    if (store_slug && !taxLoaded) {
      fetchStoreSettings();
    }
  }, [store_slug, taxLoaded]);

  useEffect(() => {
    let cancelled = false;
    getCheckoutPaymentOptions(store_slug)
      .then((options) => {
        if (cancelled) return;
        setPayOptions(options);
        // Where the shop takes no order without online payment, start on a method it does take.
        if (!options.codEnabled) {
          setPayChoice((choice) => ({ ...choice, method: options.bkash ? "bkash" : "bangla_qr" }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [store_slug]);

  // Fire InitiateCheckout once when cart data is ready
  const hasTrackedCheckout = useRef(false);
  useEffect(() => {
    if (isMounted && !isLoadingOverall && cartItems.length > 0 && !hasTrackedCheckout.current) {
      hasTrackedCheckout.current = true;
      fbq(FbEvent.INITIATE_CHECKOUT, {
        // Variant ID when present, matching the catalog feed's g:id.
        content_ids: cartItems.map((i) => i.variantId ?? i.productId),
        content_type: "product",
        num_items: cartItems.reduce((sum, i) => sum + i.quantity, 0),
        value: calculations.subtotal,
        currency: storeCurrency,
      }, store_slug);
    }
  }, [isMounted, isLoadingOverall, cartItems, calculations.subtotal, storeCurrency, store_slug]);

  // Fire Lead once a real phone number has been typed — a COD shopper who
  // leaves after this point is still a contact Meta can retarget and learn from.
  const hasTrackedLead = useRef(false);
  const leadPhone = checkoutFormData.phone ?? "";
  const leadName = checkoutFormData.name ?? "";
  useEffect(() => {
    if (hasTrackedLead.current || !isMounted || isLoadingOverall || cartItems.length === 0) return;
    if (!/^(?:880|0)1\d{9}$/.test(leadPhone.replace(/\D/g, ""))) return;
    hasTrackedLead.current = true;
    fbq(FbEvent.LEAD, {
      content_ids: cartItems.map((i) => i.variantId ?? i.productId),
      content_type: "product",
      num_items: cartItems.reduce((sum, i) => sum + i.quantity, 0),
      value: calculations.subtotal,
      currency: storeCurrency,
    }, store_slug, { phone: leadPhone, name: leadName || undefined });
  }, [isMounted, isLoadingOverall, cartItems, leadPhone, leadName, calculations.subtotal, storeCurrency, store_slug]);

  // Save the shopper (phone, name, city, cart) so the store owner can follow up
  // if they leave without ordering. Debounced so typing doesn't hit the server
  // on every keystroke, and stopped for good once the order is placed.
  const orderPlacedRef = useRef(false);
  const leadCity = checkoutFormData.city ?? "";
  const leadCartKey = cartItems.map((i) => `${i.variantId ?? i.productId}:${i.quantity}`).join("|");
  useEffect(() => {
    if (orderPlacedRef.current || !isMounted || isLoadingOverall || cartItems.length === 0) return;
    if (!/^(?:880|0)1\d{9}$/.test(leadPhone.replace(/\D/g, ""))) return;

    const timer = setTimeout(() => {
      if (orderPlacedRef.current) return;
      fetch("/api/checkout-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_slug,
          phone: leadPhone,
          name: leadName,
          city: leadCity,
          items: cartItems.map((i) => ({ name: i.productName, quantity: i.quantity, price: i.displayPrice })),
          value: calculations.subtotal,
          currency: storeCurrency,
        }),
      }).catch(() => {});
    }, 1500);

    return () => clearTimeout(timer);
    // cartItems is represented by leadCartKey so a re-render with identical items doesn't reset the timer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMounted, isLoadingOverall, leadPhone, leadName, leadCity, leadCartKey, calculations.subtotal, storeCurrency, store_slug]);

  // Check minimum order amount - WITHOUT NOTIFICATION
  useEffect(() => {
    if (isMounted && minOrderAmount > 0 && calculations.subtotal < minOrderAmount && !isLoadingOverall) {
      // Only set the flag to true, no notification
      minOrderCheckComplete.current = true;
    } else if (isMounted && calculations.subtotal >= minOrderAmount && !isLoadingOverall) {
      minOrderCheckComplete.current = true;
    }
  }, [isMounted, minOrderAmount, calculations.subtotal, isLoadingOverall]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (
      isMounted &&
      cartItems.length === 0 &&
      !isLoadingOverall &&
      !showInvoice &&
      hasAttemptedCheckout.current
    ) {
      const redirectTimer = setTimeout(() => {
        router.push(`${storeBase(store_slug)}/order-status`);
      }, 2000);

      return () => clearTimeout(redirectTimer);
    }
  }, [
    isMounted,
    cartItems.length,
    store_slug,
    router,
    isLoadingOverall,
    showInvoice,
  ]);

  // Only process orders after checkout form submission, not on initial page load
  const hasAttemptedCheckout = useRef(false);

  const displayCurrency = currencyLoading ? "" : (currency ?? "");
  const displayCurrencyIconSafe = displayCurrency || "BDT";

  // Shipping change handler
  const handleShippingChange = useCallback(
    (shippingMethod: string, fee: number) => {
      setSelectedShipping(shippingMethod);
      setShippingFee(fee);
    },
    [],
  );

  // Auto-apply coupons: once the cart is known, apply the best valid coupon
  // the owner flagged `auto_apply` — silently (no error toast; a coupon that
  // doesn't fit this cart is simply skipped). Stops for good as soon as the
  // customer applies or removes a coupon themselves, so their choice wins.
  // Re-runs when the subtotal changes so a min_order_amount reached later is
  // picked up, and a coupon that no longer fits is dropped.
  // The cart's lines for the coupon check: a coupon limited to categories counts only its own categories' lines.
  const couponLines = useMemo(
    () => cartItems.map((i) => ({ productId: i.productId, amount: i.displayPrice * i.quantity })),
    [cartItems],
  );
  const couponTouchedByUser = useRef(false);
  const autoAppliedCode = useRef<string | null>(null);
  useEffect(() => {
    if (!isMounted || cartLoading || calculations.subtotal <= 0) return;
    if (couponTouchedByUser.current) return;
    let cancelled = false;
    (async () => {
      try {
        const storeId = await getStoreIdBySlug(store_slug);
        if (!storeId) return;
        const candidates = await getAutoApplyCoupons(storeId);
        const results = await Promise.all(
          candidates.map((c) => validateCoupon(c.code, storeId, calculations.subtotal, null, couponLines)),
        );
        if (cancelled || couponTouchedByUser.current) return;
        const best = results
          .filter((r) => r.valid && r.coupon)
          .sort((a, b) => b.discountAmount - a.discountAmount)[0];
        if (best?.coupon) {
          autoAppliedCode.current = best.coupon.code;
          setCouponCode(best.coupon.code);
          setAppliedCoupon(best);
        } else if (autoAppliedCode.current) {
          autoAppliedCode.current = null;
          setCouponCode("");
          setAppliedCoupon(null);
        }
      } catch {
        /* auto-apply is best-effort; the customer can still enter a code */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isMounted, cartLoading, calculations.subtotal, couponLines, store_slug]);

  // Coupon apply/remove — this is only a live preview; the discount is
  // always (re)computed server-side again in createCustomerOrder right
  // before the order commits, so a stale/raced preview here can never
  // overcharge or undercharge the actual order.
  const handleApplyCoupon = useCallback(async (codeOverride?: string) => {
    // Accepts an explicit code (e.g. picked from the checkout coupon dropdown)
    // instead of always reading the couponCode state, since calling
    // setCouponCode(code) and applying in the same tick would otherwise apply
    // against the not-yet-updated state value.
    const code = codeOverride ?? couponCode;
    if (!code.trim()) return;
    couponTouchedByUser.current = true;
    if (codeOverride) setCouponCode(codeOverride);
    setCouponValidating(true);
    try {
      const storeId = await getStoreIdBySlug(store_slug);
      if (!storeId) throw new Error("Store not found");
      const result = await validateCoupon(code, storeId, calculations.subtotal, null, couponLines);
      setAppliedCoupon(result);
      if (!result.valid) {
        notify.error(result.error || "Invalid coupon code");
      }
    } catch (error: any) {
      setAppliedCoupon({ valid: false, discountAmount: 0, error: error.message });
      notify.error(error.message || "Could not apply coupon");
    } finally {
      setCouponValidating(false);
    }
  }, [couponCode, calculations.subtotal, couponLines, store_slug, notify]);

  const handleRemoveCoupon = useCallback(() => {
    couponTouchedByUser.current = true;
    setCouponCode("");
    setAppliedCoupon(null);
  }, []);

  // Member discount. Like the coupon, this is only a live preview: createCustomerOrder
  // works the discount out again on the server before the order is saved.
  const memberDiscount = memberPreview?.applied ? memberPreview.discount : 0;
  const cartSignature = cartItems
    .map((i) => `${i.productId}:${i.variantId ?? ""}:${i.quantity}:${i.displayPrice}`)
    .join("|");
  const memberStoreId = useRef<string | null>(null);

  const previewMember = useCallback(
    async (number: string) => {
      if (!memberStoreId.current) memberStoreId.current = await getStoreIdBySlug(store_slug);
      if (!memberStoreId.current) return null;
      return previewStorefrontMemberDiscount(memberStoreId.current, {
        membershipNumber: number || undefined,
        phone: leadPhone || undefined,
        lines: cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.displayPrice })),
      });
    },
    // cartItems is read through cartSignature, so a quantity or price change refreshes the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store_slug, leadPhone, cartSignature],
  );

  // A signed-in member is recognised without typing anything; a typed number is re-checked
  // whenever the cart or the phone number changes.
  useEffect(() => {
    if (!isMounted || cartLoading || cartItems.length === 0) return;
    if (!membershipEnabled || (!isUserLoggedIn && !appliedMemberNumber)) {
      setMemberPreview(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await previewMember(appliedMemberNumber);
      if (cancelled || !result) return;
      setMemberPreview(result.applied ? result : null);
      if (result.applied) {
        couponTouchedByUser.current = true;
        setCouponCode("");
        setAppliedCoupon(null);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isMounted, cartLoading, cartItems.length, isUserLoggedIn, appliedMemberNumber, membershipEnabled, previewMember]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storeId = memberStoreId.current ?? (await getStoreIdBySlug(store_slug));
      if (!storeId) return;
      memberStoreId.current = storeId;
      const enabled = await isMembershipEnabled(storeId);
      if (!cancelled) setMembershipEnabled(enabled);
    })();
    return () => {
      cancelled = true;
    };
  }, [store_slug]);

  const handleApplyMember = useCallback(async () => {
    const number = memberNumber.trim();
    if (!number) return;
    if (!/^(?:880|0)1\d{9}$/.test(leadPhone.replace(/\D/g, ""))) {
      setMemberMessage(t.checkout.memberNeedPhone);
      return;
    }
    setMemberValidating(true);
    setMemberMessage(null);
    try {
      const result = await previewMember(number);
      if (result?.applied) {
        setAppliedMemberNumber(number);
        setMemberPreview(result);
        couponTouchedByUser.current = true;
        setCouponCode("");
        setAppliedCoupon(null);
      } else {
        setMemberMessage(t.checkout.memberNotApplied);
      }
    } finally {
      setMemberValidating(false);
    }
  }, [memberNumber, leadPhone, previewMember, t]);

  const handleRemoveMember = useCallback(() => {
    setAppliedMemberNumber("");
    setMemberNumber("");
    setMemberPreview(null);
    setMemberMessage(null);
  }, []);

  // Create temp order data for invoice
  const createTempOrderData = useCallback(
    (
      values: CustomerCheckoutFormValues,
      customerId: string | undefined,
      result: any,
    ): StoreOrder => {
      const orderItems: OrderItem[] = cartItems.map((item) => ({
        id: `temp-item-${Date.now()}-${item.productId}`,
        product_id: item.productId,
        variant_id: item.variantId || null,
        quantity: item.quantity,
        unit_price: item.displayPrice,
        total_price: item.displayPrice * item.quantity,
        product_name: item.productName,
        variant_details: item.variant || null,
        products: item.product
          ? {
              id: item.product.id,
              name: item.product.name,
              product_images: item.product.product_images || [],
            }
          : undefined,
        product_variants: item.variant
          ? {
              id: item.variant.id,
              product_images: item.variant.product_images || [],
            }
          : undefined,
      }));

      const orderId = result.orderId || `order-${Date.now()}`;
      const orderNumber =
        result.orderNumber || `ORD-${Date.now().toString().slice(-6)}`;

      const shippingAddress = {
        customer_name: values.name,
        phone: values.phone,
        address: values.shippingAddress,
        address_line_1: values.shippingAddress,
        city: values.city,
        country: values.country,
      };

      const billingAddress = {
        customer_name: values.name,
        phone: values.phone,
        address: values.shippingAddress,
        address_line_1: values.shippingAddress,
        city: values.city,
        country: values.country,
      };

      // A member discount replaces the coupon.
      const discountAmount = memberDiscount > 0 ? memberDiscount : appliedCoupon?.valid ? appliedCoupon.discountAmount : 0;
      const totalWithTax = Math.round(
        calculations.totalPrice - discountAmount + shippingFee + taxAmount,
      );

      // Email is always empty for guest checkout
      const customerEmail = "";

      return {
        id: orderId,
        order_number: orderNumber,
        customer_id: customerId || "temp-customer",
        store_id: invoiceStoreData?.id || "temp-store-id",
        status: OrderStatus.PENDING,
        subtotal: calculations.subtotal,
        tax_amount: taxAmount > 0 ? taxAmount : 0,
        discount_amount: discountAmount,
        coupon_code: memberDiscount > 0 ? null : appliedCoupon?.valid ? couponCode.toUpperCase() : null,
        shipping_fee: shippingFee,
        total_amount: totalWithTax,
        currency: displayCurrencyIconSafe,
        payment_status: PaymentStatus.PENDING,
        payment_method: "cod",
        shipping_address: shippingAddress,
        billing_address: billingAddress,
        notes: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        order_date: new Date().toISOString(),
        order_items: orderItems,
        customers: {
          id: customerId || "temp-customer",
          first_name: values.name.split(" ")[0] || values.name,
          email: customerEmail,
          phone: values.phone,
        },
        stores: invoiceStoreData
          ? {
              id: invoiceStoreData.id,
              store_name: invoiceStoreData.store_name,
              store_slug: invoiceStoreData.store_slug,
              business_address: invoiceStoreData.business_address,
              contact_phone: invoiceStoreData.contact_phone,
              contact_email: invoiceStoreData.contact_email,
            }
          : {
              id: "temp-store",
              store_name: store_slug,
              store_slug: store_slug,
              business_address: "Business address not available",
              contact_phone: "Phone not available",
              contact_email: "Email not available",
            },
        delivery_option: selectedShipping as any,
      };
    },
    [
      cartItems,
      calculations.totalPrice,
      calculations.subtotal,
      shippingFee,
      taxAmount,
      invoiceStoreData,
      displayCurrencyIconSafe,
      store_slug,
      selectedShipping,
      appliedCoupon,
      couponCode,
      memberDiscount,
    ],
  );

  // Helper function to get store ID
  const getStoreId = useCallback(
    async (storeSlug: string): Promise<string | null> => {
      const { data, error } = await supabase
        .from("stores")
        .select("id")
        .eq("store_slug", storeSlug)
        .single();

      if (error) {
        console.error("Error getting store ID:", error);
        return null;
      }
      return data.id;
    },
    [],
  );

  // Find customer by phone only
  const findCustomerByPhone = useCallback(
    async (phone: string, storeSlug: string) => {
      return await getCustomerByPhone(phone, storeSlug);
    },
    [],
  );

  // ✅ SIMPLIFIED: Main checkout handler - PHONE-ONLY, NO ACCOUNT CREATION
  const handleCheckoutSubmit = useCallback(
    async (values: CustomerCheckoutFormValues) => {
      if (cartItems.length === 0) return notify.error(t.checkout.cartEmptyError);
      if (!selectedShipping)
        return notify.error(t.checkout.selectShippingError);

      // Check minimum order amount WITHOUT NOTIFICATION - just validation
      if (minOrderAmount > 0 && calculations.subtotal < minOrderAmount) {
        const shortfall = minOrderAmount - calculations.subtotal;
        return notify.error(
          `${t.checkout.minOrderWarningPrefix} ${currency || "৳"}${minOrderAmount.toFixed(2)}. ${t.checkout.addMoreToProceed} ${currency || "৳"}${shortfall.toFixed(2)} ${t.checkout.moreToProceedError}`
        );
      }

      setIsProcessing(true);
      clearAccountCreationFlags();

      try {
        const formDataWithShipping = {
          ...values,
          email: "", // Always empty for simple checkout
          password: "", // Always empty for simple checkout
          shippingMethod: selectedShipping,
          shippingFee,
          taxAmount,
        };

        let storeCustomerId: string = "";
        const storeId = await getStoreId(store_slug);
        if (!storeId) throw new Error("Store not found");

        // 🔐 LOGGED IN USER FLOW (still supports logged-in users)
        if (isUserLoggedIn && session?.user) {
          // For logged-in users, the auth_user_id link is the authoritative
          // "this is me" check — their store_customers row may already exist
          // (e.g. created at signup with no phone set), so check that first
          // before falling back to phone match / creating a new row.
          const existing =
            (await getCustomerByAuthUserId(session.user.id, store_slug)) ||
            (await findCustomerByPhone(values.phone, store_slug));

          if (existing) {
            storeCustomerId = existing.id;

            if (existing.profile_id) {
              await updateCheckoutCustomerProfile(existing.profile_id, values);
            } else {
              await createCheckoutCustomerProfile(existing.id, storeId, values);
            }
          } else {
            // Create new customer for logged-in user
            const newCustomer = await createCustomer({
              store_id: storeId,
              first_name: values.name,
              email: session.user.email ?? undefined,
              phone: values.phone,
              auth_user_id: session.user.id,
              address_line_1: values.shippingAddress,
              city: values.city,
              postal_code: values.postCode,
              country: values.country,
            });

            storeCustomerId = newCustomer.id;
          }
        } else {
          // 🧑‍🧾 GUEST / NON-LOGGED USER (SIMPLE PHONE-ONLY CHECKOUT)
          const existing = await findCustomerByPhone(values.phone, store_slug);

          if (existing) {
            storeCustomerId = existing.id;

            if (existing.profile_id) {
              await updateCheckoutCustomerProfile(existing.profile_id, values);
            } else {
              await createCheckoutCustomerProfile(existing.id, storeId, values);
            }

            // DO NOT show notification about account creation
            // User will see order success message instead
          } else {
            // Guest checkout without account
            const newCustomer = await createCustomer({
              store_id: storeId,
              first_name: values.name,
              phone: values.phone,
              address_line_1: values.shippingAddress,
              city: values.city,
              postal_code: values.postCode,
              country: values.country,
            });

            storeCustomerId = newCustomer.id;
          }
        }

        if (!storeCustomerId) {
          return notify.error(t.checkout.failedCreateCustomer);
        }

        // Everything Meta can match on, hashed server-side — raises Event Match Quality.
        const buyerIdentity = {
          phone: values.phone,
          name: values.name,
          city: values.city,
          postCode: values.postCode,
          country: values.country,
        };

        fbq(FbEvent.ADD_PAYMENT_INFO, {
          content_ids: cartItems.map((i) => i.variantId ?? i.productId),
          content_type: "product",
          value: calculations.totalPrice + shippingFee + taxAmount,
          currency: storeCurrency,
        }, store_slug, buyerIdentity);

        const onlinePayment =
          payChoice.method === "cod"
            ? undefined
            : { method: payChoice.method, part: shippingFee > 0 ? payChoice.part : ("full" as const) };
        const result = await processOrder(
          formDataWithShipping,
          storeCustomerId,
          "cod",
          selectedShipping,
          shippingFee,
          cartItems,
          calculations,
          taxAmount,
          memberDiscount > 0 ? undefined : appliedCoupon?.valid ? couponCode : undefined,
          memberDiscount > 0 ? memberDiscount : appliedCoupon?.valid ? appliedCoupon.discountAmount : 0,
          appliedMemberNumber || undefined,
          onlinePayment,
        );

        if (!result.success) {
          if (recoverFromStaleDeploy(result.error)) return;
          return notify.error(result.error || t.checkout.failedPlaceOrder);
        }

        // High-risk phone numbers have their Purchase event held (not fired
        // here) until the order is confirmed delivered — see updateOrder.ts.
        if (result.fbPurchaseEventStatus !== "held") {
          fbq(FbEvent.PURCHASE, {
            // Variant ID when present, matching the catalog feed's g:id.
            content_ids: cartItems.map((i) => i.variantId ?? i.productId),
            // Per-item breakdown so the pixel-analytics "Top Products" table
            // can attribute revenue per product — a single order can contain
            // several different products, so the flat content_name/value
            // fields don't say which product the money belongs to.
            contents: cartItems.map((i) => ({
              id: i.variantId ?? i.productId,
              name: i.productName,
              quantity: i.quantity,
              item_price: i.displayPrice,
            })),
            content_type: "product",
            num_items: cartItems.reduce((sum, i) => sum + i.quantity, 0),
            value: calculations.totalPrice + shippingFee + taxAmount,
            currency: storeCurrency,
            order_id: result.orderNumber,
          }, store_slug, buyerIdentity);
        }

        // Order placed: stop saving this shopper as an abandoned checkout and
        // close out the lead they already left.
        orderPlacedRef.current = true;
        fetch("/api/checkout-lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ store_slug, phone: values.phone, converted: true }),
        }).catch(() => {});

        // Paying online: the order is already saved, so go to its own payment page. That link survives a reload
        // while the shopper is away in their bKash or bank app.
        if (result.payToken) {
          setOpeningPayment(true);
          rememberPayment(store_slug, result.payToken);
          router.replace(`${storeBase(store_slug)}/pay/${result.payToken}`);
          return;
        }

        setInvoiceData(createTempOrderData(values, storeCustomerId, result));
        setShowInvoice(true);
        hasAttemptedCheckout.current = true;

        // Success message - show only once
        if (isUserLoggedIn) {
          notify.success(t.checkout.orderPlacedSuccess);
        } else {
          notify.success(t.checkout.orderPlacedSuccess);

          // Show tracking information - only once
          setTimeout(() => {
            notify.info(
              `${t.checkout.trackOrderHintPrefix} ${values.phone} ${t.checkout.trackOrderHintSuffix}`,
              { duration: 5000 },
            );
          }, 1000);
        }

        // Clear cart after successful order
        setTimeout(() => clearStoreCart(store_slug), 3000);
      } catch (error: any) {
        console.error("❌ Checkout error:", error);
        if (recoverFromStaleDeploy(error?.message)) return;
        notify.error(error.message || t.checkout.unexpectedError);
      } finally {
        setIsProcessing(false);
      }
    },
    [
      cartItems,
      selectedShipping,
      shippingFee,
      taxAmount,
      minOrderAmount,
      currency,
      storeCurrency,
      notify,
      clearAccountCreationFlags,
      isUserLoggedIn,
      store_slug,
      session,
      getStoreId,
      processOrder,
      calculations,
      createTempOrderData,
      clearStoreCart,
      findCustomerByPhone,
      t,
      appliedCoupon,
      couponCode,
      memberDiscount,
      appliedMemberNumber,
      payChoice,
      router,
    ],
  );

  // Store loading check
  if (isLoadingOverall || openingPayment) {
    return <StoreLoadingSkeleton />;
  }

  // Store not found
  if (storeError || !invoiceStoreData) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">{t.checkout.storeNotFound}</h1>
          <p>{t.checkout.storeNotFoundDesc}</p>
        </div>
      </div>
    );
  }

  // Products failed to load (e.g. a dropped connection) — offer a retry
  // instead of claiming the cart is empty.
  if (cartItems.length === 0 && cartError && !showInvoice && !hasAttemptedCheckout.current) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-lg font-semibold text-foreground">{t.checkout.cartLoadFailed}</p>
          <p className="text-sm text-muted-foreground mt-2">{t.checkout.cartLoadFailedDesc}</p>
          <button
            onClick={retryCart}
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm bg-primary text-primary-foreground hover:bg-primary-hover active:scale-95 transition-all duration-200"
          >
            {t.checkout.tryAgain}
          </button>
        </div>
      </div>
    );
  }

  // Cart is empty and checkout was never attempted (e.g. the user hit
  // "Clear Cart" on this page) — show a real empty state with a way back
  // to shopping, not the post-order skeleton below. That skeleton has no
  // exit of its own; it only ever resolves via the redirect effect above,
  // which is gated behind hasAttemptedCheckout — without this check first,
  // a manually-cleared cart got stuck on it forever.
  if (cartItems.length === 0 && !isLoadingOverall && !showInvoice && !hasAttemptedCheckout.current) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-lg font-semibold text-foreground">{t.cart.cartEmpty}</p>
          <p className="text-sm text-muted-foreground mt-2">{t.cart.addProductsPrompt}</p>
          <button
            onClick={() => router.push(`${storeBase(store_slug)}/shop`)}
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm bg-primary text-primary-foreground hover:bg-primary-hover active:scale-95 transition-all duration-200"
          >
            {t.cart.continueShoppingAt} {store_slug}
          </button>
        </div>
      </div>
    );
  }

  // Order complete — cart was cleared right after a successful checkout;
  // this briefly bridges to the redirect effect above before it fires.
  if (cartItems.length === 0 && !isLoadingOverall && !showInvoice) {
    return <OrderCompleteSkeleton />;
  }

  return (
    <>
      <UnifiedCheckoutLayout
        storeSlug={store_slug}
        cartItems={cartItems}
        calculations={calculations}
        loading={isLoadingOverall}
        error={cartError}
        onCheckout={handleCheckoutSubmit}
        onShippingChange={handleShippingChange}
        selectedShipping={selectedShipping}
        shippingFee={shippingFee}
        taxAmount={taxAmount}
        minOrderAmount={minOrderAmount}
        isProcessing={isSubmitting}
        mode="checkout"
        couponCode={couponCode}
        onCouponCodeChange={setCouponCode}
        onApplyCoupon={handleApplyCoupon}
        onRemoveCoupon={handleRemoveCoupon}
        appliedCoupon={appliedCoupon}
        couponValidating={couponValidating}
        memberDiscount={memberDiscount}
        memberLabel={memberPreview?.applied ? `${memberPreview.memberNumber} · ${memberPreview.planName}` : null}
        memberNumber={memberNumber}
        onMemberNumberChange={membershipEnabled ? setMemberNumber : undefined}
        onApplyMember={membershipEnabled ? handleApplyMember : undefined}
        onRemoveMember={handleRemoveMember}
        memberValidating={memberValidating}
        memberMessage={memberMessage}
        submitLabel={(totalAmount) => {
          if (payChoice.method === "cod" || !payOptions || !(payOptions.bkash || payOptions.qr)) return undefined;
          const payNow = payChoice.part === "delivery" && shippingFee > 0 ? shippingFee : totalAmount;
          return `${t.onlinePay.continueToPay} ৳${formatNum(payNow)}`;
        }}
        renderPayment={
          payOptions && (payOptions.bkash || payOptions.qr)
            ? (totalAmount) => (
                <PaymentMethodSelect
                  options={payOptions}
                  value={payChoice}
                  onChange={setPayChoice}
                  deliveryFee={shippingFee}
                  total={totalAmount}
                />
              )
            : undefined
        }
      />

      <AnimatePresence>
        {showInvoice && invoiceData && (
          <AnimatedInvoice
            isOpen={showInvoice}
            onClose={() => {
              setShowInvoice(false);
              setTimeout(() => {
                clearAccountCreationFlags();
                clearFormData();
              }, 1000);
              router.push(`${storeBase(store_slug)}/order-status`);
            }}
            orderData={invoiceData}
            showCloseButton={true}
          />
        )}
      </AnimatePresence>
    </>
  );
}
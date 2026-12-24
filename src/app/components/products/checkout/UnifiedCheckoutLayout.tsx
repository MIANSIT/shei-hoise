"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { m } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShoppingBag, User, ChevronRight, ChevronLeft, ChevronDown, Tag, X, CircleAlert, Clock, Crown } from "lucide-react";
import { Input } from "@/components/ui/input";
import CartItemsList from "../../cart/CartItemList";
import CheckoutForm from "./UserCheckoutForm";
import ShippingMethod from "./ShippingMethod";
import { CartProductWithDetails, CartCalculations } from "@/lib/types/cart";
import useCartStore from "@/lib/store/cartStore";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { CustomerCheckoutFormValues } from "@/lib/schema/checkoutSchema";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useIsMobile } from "@/lib/hook/useIsMobile";
import type { Coupon, CouponValidationResult } from "@/lib/types/coupon";
import { CouponDiscountType } from "@/lib/types/enums";
import { getStoreIdBySlug } from "@/lib/queries/stores/getStoreIdBySlug";
import { getStorefrontCoupons } from "@/lib/queries/coupons/getStorefrontCoupons";

interface UnifiedCheckoutLayoutProps {
  storeSlug: string;
  cartItems: CartProductWithDetails[];
  calculations: CartCalculations;
  loading: boolean;
  error: string | null;
  onCheckout: (values: CustomerCheckoutFormValues) => void;
  onShippingChange: (method: string, fee: number) => void;
  selectedShipping: string;
  shippingFee: number;
  taxAmount: number;
  minOrderAmount?: number;
  isProcessing: boolean;
  mode?: "checkout" | "confirm";
  /** ISO timestamp the shared order link expires at — only meaningful (and only shown) when mode is "confirm". */
  expiresAt?: string | null;
  couponCode?: string;
  onCouponCodeChange?: (code: string) => void;
  /** Pass a code to apply it directly (e.g. picked from the dropdown) instead of reading the couponCode state, avoiding a stale-value race between the two. */
  onApplyCoupon?: (code?: string) => void;
  onRemoveCoupon?: () => void;
  appliedCoupon?: CouponValidationResult | null;
  couponValidating?: boolean;
  /** The member discount verified for this shopper, whole taka. It replaces any coupon: only one applies. */
  memberDiscount?: number;
  /** "PAW-126-001 · Special", shown beside the applied member discount. */
  memberLabel?: string | null;
  /** The membership number being typed. The box is only offered when onApplyMember is given. */
  memberNumber?: string;
  onMemberNumberChange?: (value: string) => void;
  onApplyMember?: () => void;
  onRemoveMember?: () => void;
  memberValidating?: boolean;
  /** Why a typed number could not be applied. */
  memberMessage?: string | null;
  /** The "how do you want to pay" box, drawn under Shipping & Tax. It is given the order total. */
  renderPayment?: (totalAmount: number) => React.ReactNode;
  /** Submit button text override, used when the shopper picks an online payment. */
  submitLabel?: (totalAmount: number) => string | undefined;
  onQuantityChange?: (
    productId: string,
    variantId: string | null,
    newQuantity: number,
    bundleSelections?: Record<string, string> | null
  ) => void;
  onRemoveItem?: (
    productId: string,
    variantId: string | null,
    bundleSelections?: Record<string, string> | null
  ) => void;
}

export default function UnifiedCheckoutLayout({
  storeSlug,
  cartItems,
  calculations,
  loading,
  error,
  onCheckout,
  onShippingChange,
  selectedShipping,
  shippingFee,
  taxAmount,
  minOrderAmount = 0,
  isProcessing,
  mode = "checkout",
  expiresAt,
  onQuantityChange,
  onRemoveItem,
  couponCode = "",
  onCouponCodeChange,
  onApplyCoupon,
  onRemoveCoupon,
  appliedCoupon,
  couponValidating = false,
  memberDiscount = 0,
  memberLabel = null,
  memberNumber = "",
  onMemberNumberChange,
  onApplyMember,
  onRemoveMember,
  memberValidating = false,
  memberMessage = null,
  renderPayment,
  submitLabel,
}: UnifiedCheckoutLayoutProps) {
  const [activeSection, setActiveSection] = useState<"cart" | "customer">(
    "cart"
  );
  const [isClearing, setIsClearing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showMemberBox, setShowMemberBox] = useState(false);

  // Ticks once a minute — this is a courtesy heads-up, not a precise timer,
  // so second-level accuracy isn't worth the extra re-renders.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (mode !== "confirm" || !expiresAt) return;
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, [mode, expiresAt]);

  const msRemaining = expiresAt ? new Date(expiresAt).getTime() - now : null;
  const expiryLabel = (() => {
    if (msRemaining == null) return null;
    if (msRemaining <= 0) return "This link has expired";
    const totalMinutes = Math.ceil(msRemaining / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const parts = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
    return `Link expires in ${parts}`;
  })();
  const expirySoon = msRemaining != null && msRemaining <= 30 * 60_000;
  const {
    icon: currencyIcon,
    loading: currencyLoading,
  } = useUserCurrencyIcon();
  const { removeItem, updateQuantity, clearStoreCart } = useCartStore();
  const t = useTranslation();
  const n = useLocalNum();

  // Coupons the store owner has flagged to show on the storefront — offered
  // here as a pick list so a customer doesn't have to already know a code.
  const [availableCoupons, setAvailableCoupons] = useState<Coupon[]>([]);
  const [showCouponDropdown, setShowCouponDropdown] = useState(false);
  const couponFieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode !== "checkout") return;
    let cancelled = false;
    (async () => {
      const storeId = await getStoreIdBySlug(storeSlug);
      if (!storeId || cancelled) return;
      const coupons = await getStorefrontCoupons(storeId);
      if (!cancelled) setAvailableCoupons(coupons);
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, storeSlug]);

  useEffect(() => {
    if (!showCouponDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (couponFieldRef.current && !couponFieldRef.current.contains(e.target as Node)) {
        setShowCouponDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showCouponDropdown]);

  const formatCouponDiscount = (coupon: Coupon) =>
    coupon.discount_type === CouponDiscountType.PERCENTAGE
      ? `${n(coupon.discount_value)}% ${t.checkout.couponOffSuffix}`
      : `${displayCurrencyIconSafe}${n(coupon.discount_value)} ${t.checkout.couponOffSuffix}`;

  const handleSelectCoupon = (coupon: Coupon) => {
    setShowCouponDropdown(false);
    onCouponCodeChange?.(coupon.code);
    onApplyCoupon?.(coupon.code);
  };
  // The cart/details split is a two-step flow on mobile and a two-column
  // layout on desktop. The slide only makes sense in the first case — on
  // desktop both panels are permanently visible, so animating them on
  // `activeSection` would drive the wrong one to opacity 0.
  const isMobile = useIsMobile();

  const panelMotion = (panel: "cart" | "customer") =>
    isMobile
      ? {
          initial: false as const,
          animate: {
            opacity: activeSection === panel ? 1 : 0,
            // Cart sits left of details, so each slides in from its own side —
            // the direction is what makes the two feel like steps rather than
            // like a swap.
            x:
              activeSection === panel
                ? 0
                : panel === "cart"
                  ? -24
                  : 24,
          },
          transition: { duration: 0.28, ease: "easeOut" as const },
        }
      : {};

  // One free-delivery product in the cart waives the fee for the whole order,
  // no matter how many other items or quantities are in it.
  const hasFreeDeliveryProduct = cartItems.some(
    (item) => item.product?.free_delivery === true
  );

  // A member discount replaces any coupon: while one applies, the coupon takes nothing off.
  const memberApplied = memberDiscount > 0;
  const couponDiscountAmount =
    !memberApplied && appliedCoupon?.valid ? appliedCoupon.discountAmount : 0;

  // Rounded to the nearest whole taka (x.5 and above rounds up) — must match
  // the total_amount createCustomerOrder stores.
  const totalWithShippingAndTax = Math.round(
    calculations.totalPrice -
      couponDiscountAmount -
      memberDiscount +
      shippingFee +
      (taxAmount > 0 ? taxAmount : 0),
  );

  const displayCurrencyIcon = currencyLoading ? null : currencyIcon ?? null;
  const displayCurrencyIconSafe = displayCurrencyIcon || "৳";

  const handleQuantityChange = (
    productId: string,
    variantId: string | null,
    newQuantity: number,
    bundleSelections?: Record<string, string> | null
  ) => {
    if (mode === "checkout") {
      updateQuantity(productId, variantId, newQuantity, bundleSelections);
    } else if (mode === "confirm" && onQuantityChange) {
      onQuantityChange(productId, variantId, newQuantity, bundleSelections);
    }
  };

  const handleRemoveItem = (
    productId: string,
    variantId: string | null,
    bundleSelections?: Record<string, string> | null
  ) => {
    if (mode === "checkout") {
      removeItem(productId, variantId, bundleSelections);
    } else if (mode === "confirm" && onRemoveItem) {
      onRemoveItem(productId, variantId, bundleSelections);
    }
  };

  const handleClearCart = () => {
    if (mode === "checkout") {
      setIsClearing(true);
      clearStoreCart(storeSlug);
      setTimeout(() => setIsClearing(false), 300);
    }
  };

  // Check if order meets minimum amount
  const meetsMinOrderAmount = minOrderAmount <= 0 || calculations.subtotal >= minOrderAmount;
  
  // Calculate shortfall if any
  const shortfallAmount = minOrderAmount > 0 ? minOrderAmount - calculations.subtotal : 0;

  if (error) {
    return (
      <div className='container mx-auto p-4 lg:p-8'>
        <div className='text-center py-12'>
          <div className='bg-red-50 border border-red-200 rounded-2xl p-6 max-w-md mx-auto shadow-lg'>
            <CircleAlert className='h-14 w-14 text-red-500 mb-4 mx-auto' />
            <h2 className='text-xl font-bold text-red-800 mb-2'>
              {t.checkout.invalidOrderData}
            </h2>
            <p className='text-red-600 mb-4'>{error}</p>
            <p className='text-sm text-muted-foreground'>
              {t.checkout.checkOrderLink}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (loading && cartItems.length === 0) {
    return (
      <div className='container mx-auto p-4 lg:p-8'>
        <div className='text-center py-12'>
          <div className='animate-pulse'>
            <div className='h-8 bg-gray-200 rounded w-64 mx-auto mb-6'></div>
            <div className='h-4 bg-gray-200 rounded w-48 mx-auto mb-8'></div>
            <div className='grid grid-cols-1 md:grid-cols-2 gap-8'>
              <div className='bg-gray-100 rounded-lg h-96'></div>
              <div className='bg-gray-100 rounded-lg h-96'></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className='container mx-auto p-4 lg:p-8 pb-20 lg:pb-8'>
      <div className='text-center lg:text-left mb-6 lg:mb-8'>
        <h1 className='text-2xl lg:text-3xl font-bold text-foreground'>
          {mode === "confirm" ? t.checkout.confirmTitle : t.checkout.title}
        </h1>
        <p className='text-sm lg:text-base text-muted-foreground mt-2'>
          {mode === "confirm"
            ? t.checkout.reviewAndDetails
            : t.checkout.completePurchase}
        </p>

        {/* Minimum Order Amount Warning */}
        {minOrderAmount > 0 && !meetsMinOrderAmount && (
          <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p className="text-yellow-800 font-medium">
              {t.checkout.minOrderWarningPrefix} {displayCurrencyIconSafe}{n(minOrderAmount.toFixed(2))}
            </p>
            <p className="text-yellow-600 text-sm mt-1">
              {t.checkout.addMoreToProceed} {displayCurrencyIconSafe}{n(shortfallAmount.toFixed(2))} {t.checkout.addMoreToProceedSuffix}
            </p>
          </div>
        )}
      </div>

      <div className='lg:hidden mb-6'>
        <div className='flex items-center justify-between text-sm mb-2'>
          <button
            onClick={() => setActiveSection("cart")}
            className={`flex items-center gap-1 ${
              activeSection === "cart"
                ? "text-stone-900 dark:text-white font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {activeSection === "customer" && (
              <ChevronLeft className='h-4 w-4' />
            )}
            {t.checkout.cartTab}
          </button>
          <button
            onClick={() => setActiveSection("customer")}
            className={`flex items-center gap-1 ${
              activeSection === "customer"
                ? "text-stone-900 dark:text-white font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.checkout.detailsTab}
            {activeSection === "cart" && <ChevronRight className='h-4 w-4' />}
          </button>
        </div>
        <div className='w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2'>
          <div
            className='bg-primary h-2 rounded-full transition-all duration-300'
            style={{ width: activeSection === "cart" ? "50%" : "100%" }}
          ></div>
        </div>
      </div>

      <div className='grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8'>
        <m.div
          className={`${
            activeSection === "customer" ? "hidden lg:block" : "block"
          }`}
          {...panelMotion("cart")}
        >
          <Card className='bg-card lg:sticky lg:top-8 rounded-2xl shadow-lg'>
            <CardHeader className='pb-4'>
              <div className='flex items-center gap-3'>
                <div className='bg-stone-100 dark:bg-gray-800 p-2 rounded-full'>
                  <ShoppingBag className='h-5 w-5 text-stone-900 dark:text-white' />
                </div>
                <div>
                  <CardTitle className='text-lg lg:text-xl font-semibold text-card-foreground'>
                    {t.checkout.yourOrder}
                  </CardTitle>
                  <p className='text-sm text-muted-foreground'>
                    {n(calculations.totalItems)}{" "}
                    {calculations.totalItems === 1 ? t.checkout.item : t.checkout.items}
                  </p>
                </div>
              </div>
              {mode === "confirm" && expiryLabel && (
                <div
                  className={`mt-3 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium w-fit ${
                    expirySoon
                      ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {expiryLabel}
                </div>
              )}
              <div className='h-1 bg-linear-to-r from-stone-700 to-stone-900 dark:from-gray-400 dark:to-white rounded-full shadow-lg mt-2'></div>
            </CardHeader>
            <CardContent className='space-y-4'>
              {cartItems.length === 0 ? (
                <div className='text-center py-8'>
                  <ShoppingBag className='h-12 w-12 text-muted-foreground mx-auto mb-3' />
                  <p className='text-muted-foreground'>
                    {t.checkout.noProductsInOrder}
                  </p>
                </div>
              ) : (
                <div className='max-h-100 lg:max-h-125 overflow-y-auto'>
                  <CartItemsList
                    items={cartItems}
                    onQuantityChange={handleQuantityChange}
                    onRemoveItem={handleRemoveItem}
                    onClearCart={mode === "checkout" ? handleClearCart : undefined}
                    isClearing={isClearing}
                    showStoreInfo={mode === "checkout"}
                    storeSlug={storeSlug}
                  />
                </div>
              )}

              {cartItems.length > 0 && (
                <div className='space-y-3 pt-4 border-t border-border'>
                  {mode === "checkout" && onApplyMember && onMemberNumberChange && (
                    <div className='pt-1'>
                      {memberApplied ? (
                        <div className='flex items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-md px-3 py-2 text-sm'>
                          <span className='flex items-center gap-1.5 text-amber-800 dark:text-amber-300 min-w-0'>
                            <Crown className='h-3.5 w-3.5 shrink-0' />
                            <span className='truncate'>
                              {t.checkout.memberAppliedPrefix}
                              {memberLabel ? ` (${memberLabel})` : ""}
                            </span>
                          </span>
                          {memberNumber.trim() && onRemoveMember && (
                            <button
                              type='button'
                              onClick={onRemoveMember}
                              className='text-muted-foreground hover:text-foreground'
                              aria-label={t.checkout.memberRemove}
                            >
                              <X className='h-4 w-4' />
                            </button>
                          )}
                        </div>
                      ) : showMemberBox ? (
                        <div className='space-y-1.5'>
                          <div className='flex gap-2'>
                            <Input
                              placeholder={t.checkout.memberPlaceholder}
                              value={memberNumber}
                              onChange={(e) => onMemberNumberChange(e.target.value)}
                              disabled={memberValidating}
                              className='h-9 text-sm'
                              aria-label={t.checkout.memberPlaceholder}
                            />
                            <Button
                              type='button'
                              variant='outline'
                              className='h-9 shrink-0'
                              onClick={onApplyMember}
                              disabled={memberValidating || !memberNumber.trim()}
                            >
                              {memberValidating ? t.checkout.memberApplying : t.checkout.memberApply}
                            </Button>
                          </div>
                          {memberMessage && <p className='text-sm text-red-600'>{memberMessage}</p>}
                        </div>
                      ) : (
                        <button
                          type='button'
                          onClick={() => setShowMemberBox(true)}
                          className='flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground'
                        >
                          <Crown className='h-3.5 w-3.5' />
                          {t.checkout.memberHave}
                        </button>
                      )}
                    </div>
                  )}

                  {mode === "checkout" && memberApplied && onApplyCoupon && (
                    <p className='text-xs text-muted-foreground'>{t.checkout.memberCouponNote}</p>
                  )}

                  {mode === "checkout" && !memberApplied && onApplyCoupon && onCouponCodeChange && (
                    <div className='pt-1'>
                      {appliedCoupon?.valid ? (
                        <div className='flex items-center justify-between bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900 rounded-md px-3 py-2 text-sm'>
                          <span className='flex items-center gap-1.5 text-green-700 dark:text-green-400'>
                            <Tag className='h-3.5 w-3.5' />
                            {t.checkout.couponAppliedPrefix} &quot;{couponCode.toUpperCase()}&quot; {t.checkout.couponAppliedSuffix}
                          </span>
                          <button
                            type='button'
                            onClick={onRemoveCoupon}
                            className='text-muted-foreground hover:text-foreground'
                            aria-label={t.checkout.couponRemove}
                          >
                            <X className='h-4 w-4' />
                          </button>
                        </div>
                      ) : (
                        <div className='space-y-1.5 relative' ref={couponFieldRef}>
                          <div className='flex gap-2'>
                            <Input
                              placeholder={t.checkout.couponPlaceholder}
                              value={couponCode}
                              onChange={(e) => onCouponCodeChange(e.target.value)}
                              onFocus={() => setShowCouponDropdown(true)}
                              disabled={couponValidating}
                              className='h-9 text-sm'
                            />
                            <Button
                              type='button'
                              variant='outline'
                              className='h-9 shrink-0'
                              onClick={() => onApplyCoupon()}
                              disabled={couponValidating || !couponCode.trim()}
                            >
                              {couponValidating ? t.checkout.couponApplying : t.checkout.couponApply}
                            </Button>
                          </div>
                          {appliedCoupon && appliedCoupon.valid === false && appliedCoupon.error && (
                            <p className='text-sm text-red-600'>{appliedCoupon.error}</p>
                          )}

                          {showCouponDropdown && (
                            <div className='absolute left-0 right-0 top-full mt-1.5 z-20 bg-popover border border-border rounded-md shadow-md max-h-72 overflow-y-auto'>
                              <div className='px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b border-border sticky top-0 bg-popover'>
                                {t.checkout.couponAvailableLabel}
                              </div>
                              {availableCoupons.length === 0 ? (
                                <p className='px-3 py-3 text-sm text-muted-foreground'>
                                  {t.checkout.couponNoneAvailable}
                                </p>
                              ) : (
                                availableCoupons.map((coupon) => (
                                  <button
                                    key={coupon.id}
                                    type='button'
                                    onClick={() => handleSelectCoupon(coupon)}
                                    className='w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left border-b border-border last:border-b-0 hover:bg-accent transition-colors'
                                  >
                                    <span className='min-w-0'>
                                      <span className='block font-mono font-bold text-sm tracking-wide truncate'>
                                        {coupon.code}
                                      </span>
                                      <span className='block text-xs text-muted-foreground truncate'>
                                        {coupon.title
                                          ? coupon.title
                                          : coupon.min_order_amount
                                            ? `${t.checkout.couponMinOrderPrefix} ${displayCurrencyIconSafe}${n(coupon.min_order_amount)}`
                                            : null}
                                      </span>
                                    </span>
                                    <span className='shrink-0 text-xs font-bold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-950/30 px-2 py-1 rounded-full'>
                                      {formatCouponDiscount(coupon)}
                                    </span>
                                  </button>
                                ))
                              )}
                              <Link
                                href={`${storeBase(storeSlug)}/coupons`}
                                target='_blank'
                                className='block px-3 py-2.5 text-center text-xs font-semibold text-primary hover:underline border-t border-border sticky bottom-0 bg-popover'
                              >
                                {t.checkout.couponViewAllOffers}
                              </Link>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className='border-t border-border pt-3'>
                    <ShippingMethod
                      storeSlug={storeSlug}
                      subtotal={calculations.subtotal}
                      selectedShipping={selectedShipping}
                      onShippingChange={onShippingChange}
                      hasFreeDeliveryProduct={hasFreeDeliveryProduct}
                    />
                  </div>

                  <div className='pt-3 border-t border-border'>
                    <div className='flex justify-between font-bold text-foreground text-lg'>
                      <span>{t.checkout.totalLabel}</span>
                      <m.span
                        key={`total-${totalWithShippingAndTax}`}
                        initial={{ scale: 1.1 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.2 }}
                      >
                        {displayCurrencyIconSafe}
                        {n(totalWithShippingAndTax)}
                      </m.span>
                    </div>

                    <button
                      type='button'
                      onClick={() => setShowDetails((v) => !v)}
                      className='mt-1.5 flex w-full items-center justify-end gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors'
                    >
                      {t.checkout.viewDetailsLabel}
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${showDetails ? "rotate-180" : ""}`}
                      />
                    </button>

                    {showDetails && (
                      <div className='mt-2.5 space-y-2 text-sm'>
                        <div className='flex justify-between text-foreground'>
                          <span>{t.checkout.subtotalLabel}</span>
                          <span>
                            {displayCurrencyIconSafe}
                            {n(calculations.subtotal.toFixed(2))}
                          </span>
                        </div>

                        {couponDiscountAmount > 0 && (
                          <div className='flex justify-between text-green-700 dark:text-green-400'>
                            <span>{t.checkout.couponDiscountLabel}</span>
                            <span>
                              -{displayCurrencyIconSafe}
                              {n(couponDiscountAmount.toFixed(2))}
                            </span>
                          </div>
                        )}

                        {memberApplied && (
                          <div className='flex justify-between text-amber-700 dark:text-amber-400'>
                            <span>{t.checkout.memberDiscountLabel}</span>
                            <span>
                              -{displayCurrencyIconSafe}
                              {n(memberDiscount.toFixed(2))}
                            </span>
                          </div>
                        )}

                        {selectedShipping && (
                          <div className='flex justify-between text-foreground'>
                            <span>{t.checkout.deliveryChargeLabel}</span>
                            <span>
                              {shippingFee > 0 ? (
                                <>
                                  {displayCurrencyIconSafe}
                                  {n(shippingFee.toFixed(2))}
                                </>
                              ) : (
                                t.checkout.freeShippingLabel
                              )}
                            </span>
                          </div>
                        )}

                        {taxAmount > 0 && (
                          <div className='flex justify-between text-foreground'>
                            <span>{t.checkout.taxAmount}</span>
                            <span>
                              {displayCurrencyIconSafe}
                              {n(taxAmount.toFixed(2))}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <Button
                    className='w-full lg:hidden bg-primary hover:bg-primary-hover text-primary-foreground mt-4'
                    onClick={() => setActiveSection("customer")}
                    disabled={!meetsMinOrderAmount}
                  >
                    {meetsMinOrderAmount ? (
                      <>
                        {t.checkout.continueToDetails}
                        <ChevronRight className='h-4 w-4 ml-2' />
                      </>
                    ) : (
                      `${t.checkout.addPrefix} ${displayCurrencyIconSafe}${n(shortfallAmount.toFixed(2))} ${t.checkout.moreSuffix}`
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </m.div>

        <m.div
          className={`${
            activeSection === "cart" ? "hidden lg:block" : "block"
          }`}
          {...panelMotion("customer")}
        >
          <div className='space-y-6'>
            <Card className='bg-card rounded-2xl shadow-lg'>
              <CardHeader className='pb-4'>
                <div className='flex items-center gap-3'>
                  <div className='bg-blue-100 p-2 rounded-full'>
                    <User className='h-5 w-5 text-blue-600' />
                  </div>
                  <div>
                    <CardTitle className='text-lg lg:text-xl font-semibold text-card-foreground'>
                      {t.checkout.customerInformation}
                    </CardTitle>
                    <p className='text-sm text-muted-foreground'>
                      {t.checkout.shippingAndContactDetails}
                    </p>
                  </div>
                </div>
                <div className='h-1 bg-linear-to-r from-blue-400 to-blue-600 rounded-full shadow-lg shadow-blue-500/30 mt-2'></div>
              </CardHeader>
              <CardContent>
                <CheckoutForm
                  onSubmit={onCheckout}
                  isLoading={isProcessing || !meetsMinOrderAmount}
                  shippingMethod={selectedShipping}
                  shippingFee={shippingFee}
                  taxAmount={taxAmount > 0 ? taxAmount : undefined}
                  totalAmount={totalWithShippingAndTax}
                  mode={mode}
                  submitLabel={mode === "checkout" ? submitLabel?.(totalWithShippingAndTax) : undefined}
                  beforeSubmit={
                    mode === "checkout" && renderPayment
                      ? renderPayment(totalWithShippingAndTax)
                      : undefined
                  }
                />

                <Button
                  variant='outline'
                  className='w-full lg:hidden mt-4'
                  onClick={() => setActiveSection("cart")}
                >
                  <ChevronLeft className='h-4 w-4 mr-2' />
                  {t.checkout.backToCart}
                </Button>
              </CardContent>
            </Card>
          </div>
        </m.div>
      </div>
    </div>
  );
}
// components/cart/CartCheckoutLayout.tsx
"use client";

import { Button } from "@/components/ui/button";
import { m } from "framer-motion";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useCartCouponPreview, type CartCouponLine } from "@/lib/hook/useCartCouponPreview";

type CartCheckoutLayoutProps = {
  subtotal: number;
  onCheckout: () => void;
  buttonText?: string;
  storeSlug: string;
  /** The cart's lines, for showing the coupon checkout will apply. */
  lines: CartCouponLine[];
};

export default function CartCheckoutLayout({
  subtotal,
  onCheckout,
  buttonText,
  storeSlug,
  lines,
}: CartCheckoutLayoutProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const coupon = useCartCouponPreview(storeSlug, lines, subtotal);
  // ✅ Simple formatting - your subtotal is already in correct dollars
  const formattedSubtotal = n(subtotal.toFixed(2));
 const {
    currency,
    // icon: currencyIcon,
    loading: currencyLoading,
  } = useUserCurrencyIcon();

    const displayCurrency = currencyLoading ? "" : currency ?? "";
  const displayCurrencyIconSafe = displayCurrency || "BDT"; // fallback
  return (
    <m.div 
      className="pt-4 border-t border-gray-700 m-4"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex justify-between mb-4">
        <span>{t.cart.subtotalLabel}</span>
        <m.span 
          className="font-bold"
          key={`subtotal-${subtotal}`}
          initial={{ scale: 1.1 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.2 }}
        >
         {formattedSubtotal} {displayCurrencyIconSafe}
        </m.span>
      </div>
      {coupon && (
        <div className="-mt-2 mb-4 space-y-2">
          <div className="flex justify-between text-sm font-semibold text-primary">
            <span>{t.cart.couponLine.replace("{code}", coupon.code)}</span>
            <span>
              −{n(coupon.discountAmount.toFixed(2))} {displayCurrencyIconSafe}
            </span>
          </div>
          <div className="flex justify-between text-base font-extrabold">
            <span>{t.cart.totalAfterCoupon}</span>
            <span>
              {n(Math.max(subtotal - coupon.discountAmount, 0).toFixed(2))} {displayCurrencyIconSafe}
            </span>
          </div>
        </div>
      )}
      <m.div
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        <Button 
          className="w-full bg-linear-to-r from-yellow-400 to-yellow-600 text-white hover:from-yellow-500 hover:to-yellow-700 cursor-pointer transition-colors duration-300"
          onClick={onCheckout}
        >
          {buttonText ?? t.cart.proceedToCheckout}
        </Button>
      </m.div>
    </m.div>
  );
}
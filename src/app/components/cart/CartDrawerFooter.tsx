"use client";

import type { ReactNode } from "react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useCartCouponPreview, type CartCouponLine } from "@/lib/hook/useCartCouponPreview";
import { CartFreeDeliveryBar } from "./CartFreeDeliveryBar";

interface CartDrawerFooterProps {
  storeSlug: string;
  subtotal: number;
  lines: CartCouponLine[];
  threshold: number;
  currency: ReactNode;
  onCheckout: () => void;
}

/**
 * Foot of the cart drawer: how far the order is from free delivery, the
 * coupon checkout will apply (when one does), and a full-width
 * "Checkout · total" button.
 */
export function CartDrawerFooter({ storeSlug, subtotal, lines, threshold, currency, onCheckout }: CartDrawerFooterProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const coupon = useCartCouponPreview(storeSlug, lines, subtotal);
  const money = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;
  const total = Math.max(subtotal - (coupon?.discountAmount ?? 0), 0);

  return (
    <footer className="border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <CartFreeDeliveryBar subtotal={subtotal} threshold={threshold} currency={currency} />
      {coupon && (
        <p className="mb-3 flex justify-between text-sm font-semibold text-primary">
          <span>{t.cart.couponLine.replace("{code}", coupon.code)}</span>
          <span>−{money(coupon.discountAmount)}</span>
        </p>
      )}
      <button
        type="button"
        onClick={onCheckout}
        style={{
          background: "linear-gradient(90deg,var(--primary),var(--primary-hover))",
          color: "var(--primary-foreground)",
          boxShadow: "0 8px 22px -8px var(--primary)",
        }}
        className="flex min-h-11.5 w-full items-center justify-center rounded-full text-[15px] font-bold active:scale-95 transition-transform"
      >
        {t.home.barCheckout} · {money(total)}
      </button>
    </footer>
  );
}

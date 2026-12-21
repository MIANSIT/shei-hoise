"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { m, AnimatePresence, useReducedMotion } from "framer-motion";
import { Copy, Check, Truck } from "lucide-react";
import { CouponDiscountType } from "@/lib/types/enums";
import type { Coupon } from "@/lib/types/coupon";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useCartSubtotal } from "@/lib/hook/useCartSubtotal";

interface CouponStripProps {
  /** Live, `show_on_storefront` coupons, featured-first — see getStorefrontCoupons. May be empty when only the delivery bar shows. */
  coupons: Coupon[];
  storeSlug: string;
  /** Store's free-delivery amount; the progress bar is left out when null or 0. */
  freeShippingThreshold?: number | null;
  /** Currency symbol shown before amounts. */
  currency?: ReactNode;
}

const ROTATE_MS = 5000;

/**
 * Top offer bar of the home page: the coupon on one side, and on the other
 * how much more the shopper needs for free delivery (updates as the cart
 * changes). Either half is left out when the store has no coupon or no
 * free-delivery amount.
 *
 * Multiple coupons take turns one at a time (cross-fade) rather than
 * scrolling, which would drag a clickable copy button past the cursor.
 * Reduced-motion viewers get the first coupon only; the rest stay reachable
 * via "view all offers".
 */
export function CouponStrip({ coupons, storeSlug, freeShippingThreshold, currency = "৳" }: CouponStripProps) {
  const [copied, setCopied] = useState(false);
  const [index, setIndex] = useState(0);
  const t = useTranslation();
  const n = useLocalNum();
  const reduceMotion = useReducedMotion();
  const { subtotal } = useCartSubtotal(storeSlug);
  // The saved cart is read from the phone before the first paint, so cart-driven text must wait for hydration.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const rotating = coupons.length > 1 && !reduceMotion;

  useEffect(() => {
    if (!rotating) return;
    setIndex(0);
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % coupons.length);
    }, ROTATE_MS);
    return () => clearInterval(id);
  }, [rotating, coupons.length]);

  const coupon = coupons[rotating ? index : 0];
  const threshold = freeShippingThreshold && freeShippingThreshold > 0 ? freeShippingThreshold : 0;
  if (!coupon && !threshold) return null;

  const money = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;
  const left = threshold - subtotal;
  const pct = threshold ? Math.min(100, (subtotal / threshold) * 100) : 0;
  const deliveryText = !threshold
    ? ""
    : !hydrated || subtotal <= 0
      ? t.home.offerFreeOver.replace("{amount}", money(threshold))
      : left > 0
        ? t.home.offerAddMore.replace("{amount}", money(left))
        : t.home.offerGotFree;

  const handleCopy = () => {
    if (!coupon) return;
    navigator.clipboard?.writeText(coupon.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const couponText = coupon
    ? coupon.title ||
      (coupon.discount_type === CouponDiscountType.PERCENTAGE
        ? `${n(coupon.discount_value)}% off`
        : `${currency}${n(coupon.discount_value)} off`)
    : "";

  const couponBody = coupon ? (
    <>
      <span className="truncate min-w-0">{couponText}</span>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy code ${coupon.code}`}
        className="flex items-center gap-1.5 border-[1.5px] border-dashed border-background/50 rounded-lg px-2 py-0.5 font-mono font-extrabold tracking-wider shrink-0 hover:bg-background/10 transition-colors"
      >
        {coupon.code}
        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      </button>
    </>
  ) : null;

  return (
    <div className="bg-foreground text-background text-[12.5px] sm:text-[13.5px] font-medium">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-1.5 min-h-10 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-4">
        {coupon && (
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 max-w-full overflow-hidden">
            {rotating ? (
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={coupon.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  className="flex items-center gap-2 sm:gap-3 min-w-0"
                >
                  {couponBody}
                </m.div>
              </AnimatePresence>
            ) : (
              couponBody
            )}
            <Link
              href={`/${storeSlug}/coupons`}
              className="underline underline-offset-2 shrink-0 text-background/80 hover:text-background"
            >
              <span className="hidden sm:inline">{t.home.couponViewOffers}</span>
              <span className="sm:hidden">{t.home.viewAll}</span>
            </Link>
          </div>
        )}

        {coupon && threshold > 0 && <span aria-hidden className="hidden sm:block w-px h-4 bg-background/25" />}

        {threshold > 0 && (
          <div className="flex items-center gap-2.5 min-w-0">
            <Truck className="w-4 h-4 shrink-0" aria-hidden />
            <span className="truncate min-w-0" aria-live="polite">{deliveryText}</span>
            <span className="w-20 sm:w-28 h-1.5 rounded-full bg-background/25 overflow-hidden shrink-0" aria-hidden>
              <span
                className="block h-full w-full origin-left rounded-full bg-linear-to-r from-orange-400 to-red-500 transition-transform duration-500"
                style={{ transform: `scaleX(${hydrated ? pct / 100 : 0})` }}
              />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { getStoreIdBySlug } from "@/lib/queries/stores/getStoreIdBySlug";
import { getAutoApplyCoupons } from "@/lib/queries/coupons/getAutoApplyCoupons";
import { validateCoupon } from "@/lib/queries/coupons/validateCoupon";

export interface CartCouponLine {
  productId: string;
  /** Line total: unit price × quantity. */
  amount: number;
  /** Units on the line. */
  quantity?: number;
}

export interface CartCouponPreview {
  code: string;
  discountAmount: number;
}

/**
 * The auto-apply coupon checkout would put on this cart, so the cart panel can show it beforehand.
 * Uses the same server check as checkout; a display only, as the order recomputes the discount.
 * @returns the best valid coupon and its discount, or null when none applies
 */
export function useCartCouponPreview(
  storeSlug: string,
  lines: CartCouponLine[],
  subtotal: number,
): CartCouponPreview | null {
  // The cart items are a new array on every render, so the effect follows their content.
  const cartKey = JSON.stringify(lines.map((l) => [l.productId, l.amount, l.quantity ?? 1]));
  const [result, setResult] = useState<{ key: string; preview: CartCouponPreview | null } | null>(null);

  useEffect(() => {
    const cartLines: CartCouponLine[] = (JSON.parse(cartKey) as [string, number, number][]).map(([productId, amount, quantity]) => ({
      productId,
      amount,
      quantity,
    }));
    if (!storeSlug || subtotal <= 0 || cartLines.length === 0) return;
    let cancelled = false;

    (async () => {
      try {
        const storeId = await getStoreIdBySlug(storeSlug);
        if (!storeId) return;
        const candidates = await getAutoApplyCoupons(storeId);
        const results = await Promise.all(
          candidates.map((c) => validateCoupon(c.code, storeId, subtotal, null, cartLines)),
        );
        const best = results
          .filter((r) => r.valid && r.coupon)
          .sort((a, b) => b.discountAmount - a.discountAmount)[0];
        if (cancelled) return;
        setResult({
          key: cartKey,
          preview: best?.coupon ? { code: best.coupon.code, discountAmount: best.discountAmount } : null,
        });
      } catch {
        /* preview only: the cart still shows its subtotal and checkout applies the coupon */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [storeSlug, cartKey, subtotal]);

  // Never show a discount worked out for an earlier version of the cart.
  return result && result.key === cartKey ? result.preview : null;
}

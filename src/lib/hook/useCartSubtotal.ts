"use client";

import { useEffect, useMemo, useState } from "react";
import useCartStore from "@/lib/store/cartStore";
import { supabase } from "@/lib/supabase";
import { getEffectivePrice, type EffectivePriceInput } from "@/lib/utils/getEffectivePrice";
import type { CartItem } from "@/lib/types/cart";

interface PriceRow extends EffectivePriceInput {
  id: string;
}

/** What the sticky cart bar and the free-delivery bar need: how much and how many. */
export interface CartSubtotal {
  /** Sum of today's selling prices for this store's cart lines. */
  subtotal: number;
  /** Total quantity across this store's cart lines (available straight away from the saved cart). */
  count: number;
}

const PRICE_COLUMNS = "id, base_price, discounted_price, sale_starts_at, sale_ends_at";

/**
 * Subtotal of one store's cart for the home page.
 *
 * The saved cart only stores product ids and quantities, so prices are read
 * for just those products (and variants), not the whole catalogue like the
 * cart drawer does. Quantity changes re-add up locally without a new fetch;
 * only a new product or variant triggers one.
 *
 * @param storeSlug - the store whose cart lines are totalled
 * @returns the subtotal and item count; subtotal is 0 until prices arrive
 */
export function useCartSubtotal(storeSlug: string): CartSubtotal {
  const cart = useCartStore((s) => s.cart);
  const lines = useMemo<CartItem[]>(() => cart.filter((c) => c.storeSlug === storeSlug), [cart, storeSlug]);

  const [prices, setPrices] = useState<Record<string, number>>({});

  // Re-fetch only when the set of products/variants changes, not on quantity edits.
  const idKey = useMemo(
    () =>
      lines
        .map((l) => `${l.productId}:${l.variantId ?? ""}`)
        .sort()
        .join(","),
    [lines],
  );

  useEffect(() => {
    if (!idKey) return;
    let cancelled = false;
    const productIds = [...new Set(lines.map((l) => l.productId))];
    const variantIds = [...new Set(lines.map((l) => l.variantId).filter((v): v is string => !!v))];

    const load = async () => {
      try {
        const [productRes, variantRes] = await Promise.all([
          supabase.from("products").select(PRICE_COLUMNS).in("id", productIds),
          variantIds.length > 0
            ? supabase.from("product_variants").select(PRICE_COLUMNS).in("id", variantIds)
            : Promise.resolve({ data: [] as PriceRow[], error: null }),
        ]);
        if (cancelled || productRes.error || variantRes.error) return;
        const next: Record<string, number> = {};
        for (const row of [...((productRes.data ?? []) as PriceRow[]), ...((variantRes.data ?? []) as PriceRow[])]) {
          next[row.id] = getEffectivePrice(row).price;
        }
        setPrices(next);
      } catch {
        // A failed price lookup only leaves the bar without a total; never block the page.
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // `lines` is derived from idKey's inputs; refetching on quantity edits is what idKey avoids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idKey]);

  return useMemo(() => {
    let subtotal = 0;
    let count = 0;
    for (const line of lines) {
      count += line.quantity;
      const unit = (line.variantId ? prices[line.variantId] : undefined) ?? prices[line.productId] ?? 0;
      subtotal += unit * line.quantity;
    }
    return { subtotal, count };
  }, [lines, prices]);
}

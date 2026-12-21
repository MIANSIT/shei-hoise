"use client";

import { useEffect, useState } from "react";
import { getStoreIdBySlug } from "@/lib/queries/stores/getStoreIdBySlug";
import { getStoreSettings } from "@/lib/queries/stores/getStoreSettings";

/**
 * The store's free-delivery amount, read when `enabled` first becomes true
 * (the cart drawer opening), so closed drawers cost nothing.
 *
 * @param storeSlug - the store whose setting is read
 * @param enabled - set false until the value is actually needed
 * @returns the amount, or 0 when the store has none (or it hasn't loaded)
 */
export function useFreeShippingThreshold(storeSlug: string, enabled: boolean): number {
  const [threshold, setThreshold] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = async () => {
      try {
        const storeId = await getStoreIdBySlug(storeSlug);
        if (!storeId) return;
        const settings = await getStoreSettings(storeId);
        if (!cancelled) setThreshold(settings?.free_shipping_threshold ?? 0);
      } catch {
        // No amount just means the delivery bar is left out; the cart still works.
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [storeSlug, enabled]);

  return threshold;
}

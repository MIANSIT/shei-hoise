"use client";

import { useEffect, useState } from "react";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { getStoreSubscription } from "@/lib/queries/subscription/getStoreSubscription";

interface PlanLimit {
  /** The plan's number for this limit, or null when it is unlimited or not set. */
  limit: number | null;
  loading: boolean;
}

/**
 * Reads one numeric limit of the store's plan, such as "max_images_per_product".
 * A missing key, or -1, means unlimited, the same rule the server uses in checkLimit.
 * The server still enforces the limit; this only lets the screen lock itself before the owner hits an error.
 * @param key the limit key in the plan's `limits`
 */
export function usePlanLimit(key: string): PlanLimit {
  const { storeId } = useCurrentUser();
  const [limit, setLimit] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    getStoreSubscription(storeId)
      .then((subscription) => {
        if (cancelled) return;
        const raw = subscription?.plan?.limits?.[key];
        setLimit(typeof raw === "number" && raw >= 0 ? raw : null);
      })
      .catch(() => {
        if (!cancelled) setLimit(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeId, key]);

  return { limit, loading };
}

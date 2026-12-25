"use client";

import { useEffect, useState } from "react";
import { getPublicPlans, type PublicPlan } from "@/lib/queries/subscription/getPublicPlans";

/** @returns the plan's feature flags, empty when it has none */
export function planFeatureFlags(plan: PublicPlan | null): Record<string, unknown> {
  const features = plan?.features;
  return features && typeof features === "object" && !Array.isArray(features)
    ? (features as Record<string, unknown>)
    : {};
}

// One shared request for the whole plan list, used to find which plan unlocks a locked page.
let plansRequest: Promise<PublicPlan[]> | null = null;

function loadPlans(): Promise<PublicPlan[]> {
  plansRequest ??= getPublicPlans()
    .catch(() => [] as PublicPlan[])
    .then((plans) => {
      if (plans.length === 0) plansRequest = null;
      return plans;
    });
  return plansRequest;
}

/**
 * Every public plan, as sold today.
 * @param enabled pass false when not needed, so shops that never see a locked page make no request
 */
export function usePublicPlans(enabled: boolean): { plans: PublicPlan[]; loading: boolean } {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadPlans().then((result) => {
      if (cancelled) return;
      setPlans(result);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { plans, loading: enabled && !loaded };
}

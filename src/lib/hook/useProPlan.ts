"use client";

import { useEffect, useState } from "react";
import { getPublicPlans, type PublicPlan } from "@/lib/queries/subscription/getPublicPlans";

const PRO_PLAN_SLUG = "pro";

// Shared by the menu and the locked pages, so moving between them asks for the plan once.
let proPlanRequest: Promise<PublicPlan | null> | null = null;

function loadProPlan(): Promise<PublicPlan | null> {
  proPlanRequest ??= getPublicPlans()
    .then((plans) => plans.find((plan) => plan.slug === PRO_PLAN_SLUG) ?? null)
    .catch(() => null)
    .then((plan) => {
      // Try again next time instead of remembering a failed request.
      if (!plan) proPlanRequest = null;
      return plan;
    });
  return proPlanRequest;
}

/**
 * The Pro plan as it is sold today (price and features come from the database).
 * @param enabled pass false when it is not needed, so shops on other plans make no request
 */
export function useProPlan(enabled: boolean): { plan: PublicPlan | null; loading: boolean } {
  const [plan, setPlan] = useState<PublicPlan | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadProPlan().then((result) => {
      if (cancelled) return;
      setPlan(result);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { plan, loading: enabled && !loaded };
}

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

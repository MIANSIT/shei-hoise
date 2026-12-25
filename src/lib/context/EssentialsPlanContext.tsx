"use client";

import { createContext, useContext } from "react";
import type { PlanFeatureFlags } from "@/lib/utils/essentialsPlan";

const EssentialsPlanContext = createContext(false);
const EMPTY_FEATURES: PlanFeatureFlags = {};
const PlanFeaturesContext = createContext<PlanFeatureFlags>(EMPTY_FEATURES);

interface EssentialsPlanProviderProps {
  value: boolean;
  /** The plan's feature switches: on an essentials plan they decide which optional pages are open. */
  features?: PlanFeatureFlags;
  children: React.ReactNode;
}

/** Set once by the dashboard layout, which already waits for the subscription, so menus never flash the full list. */
export function EssentialsPlanProvider({ value, features = EMPTY_FEATURES, children }: EssentialsPlanProviderProps) {
  return (
    <EssentialsPlanContext.Provider value={value}>
      <PlanFeaturesContext.Provider value={features}>{children}</PlanFeaturesContext.Provider>
    </EssentialsPlanContext.Provider>
  );
}

/**
 * Whether the shop is on a plan with only Orders, Products and Customers (plus the pages its plan switches on).
 * @returns false outside the dashboard, so shared components keep working unchanged
 */
export function useIsEssentialsPlan(): boolean {
  return useContext(EssentialsPlanContext);
}

/** @returns the shop's plan feature switches, empty outside the dashboard */
export function usePlanFeatureFlags(): PlanFeatureFlags {
  return useContext(PlanFeaturesContext);
}

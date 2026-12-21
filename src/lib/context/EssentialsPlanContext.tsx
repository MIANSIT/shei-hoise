"use client";

import { createContext, useContext } from "react";

const EssentialsPlanContext = createContext(false);

interface EssentialsPlanProviderProps {
  value: boolean;
  children: React.ReactNode;
}

/** Set once by the dashboard layout, which already waits for the subscription, so menus never flash the full list. */
export function EssentialsPlanProvider({ value, children }: EssentialsPlanProviderProps) {
  return <EssentialsPlanContext.Provider value={value}>{children}</EssentialsPlanContext.Provider>;
}

/**
 * Whether the shop is on a plan with only Orders, Products and Customers.
 * @returns false outside the dashboard, so shared components keep working unchanged
 */
export function useIsEssentialsPlan(): boolean {
  return useContext(EssentialsPlanContext);
}

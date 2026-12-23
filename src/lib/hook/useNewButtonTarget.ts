"use client";

import { useCallback, useSyncExternalStore } from "react";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { useIsEssentialsPlan } from "@/lib/context/EssentialsPlanContext";
import { useTranslation } from "@/lib/hook/useTranslation";

export type NewButtonTarget = "order" | "quick-sale";

const STORAGE_KEY = "sidebar-new-button-target";
const CHANGE_EVENT = "new-button-target-change";

export const NEW_BUTTON_ROUTES: Record<NewButtonTarget, string> = {
  order: "/dashboard/orders/create-order",
  "quick-sale": "/dashboard/orders/quick-sale",
};

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readSaved(): NewButtonTarget {
  return window.localStorage.getItem(STORAGE_KEY) === "quick-sale" ? "quick-sale" : "order";
}

/**
 * What the "New order" button opens — the order form or Quick Sale. The owner picks it once
 * (in the sidebar menu) and the sidebar button and the phone tab bar both follow it.
 * Remembered on this device. Falls back to whichever the person is allowed to open.
 */
export function useNewButtonTarget() {
  const t = useTranslation();
  const { can, isOwner } = usePermissions();
  const canOrder = isOwner || can("orders.add");
  const isEssentials = useIsEssentialsPlan();
  const canQuickSale = !isEssentials && (isOwner || can("pos.view"));

  const saved = useSyncExternalStore(subscribe, readSaved, (): NewButtonTarget => "order");

  const setTarget = useCallback((next: NewButtonTarget) => {
    window.localStorage.setItem(STORAGE_KEY, next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const target: NewButtonTarget =
    saved === "quick-sale" && canQuickSale ? "quick-sale" : canOrder ? "order" : "quick-sale";

  return {
    target,
    setTarget,
    canOrder,
    canQuickSale,
    show: canOrder || canQuickSale,
    href: NEW_BUTTON_ROUTES[target],
    label: target === "quick-sale" ? t.admin.menuQuickSale : t.admin.menuCreateOrder,
  };
}

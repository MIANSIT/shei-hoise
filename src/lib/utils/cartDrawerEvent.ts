"use client";

import { useEffect, useRef } from "react";

/** Name of the window event that asks the storefront header to open the cart drawer. */
export const OPEN_CART_EVENT = "shei:open-cart";

/** Opens the cart drawer from anywhere on the storefront (the drawer itself lives in the header). */
export function openCartDrawer(): void {
  window.dispatchEvent(new Event(OPEN_CART_EVENT));
}

/**
 * Calls `onOpen` whenever something asks for the cart drawer to open.
 * @param onOpen - should set the header's "cart is open" state
 */
export function useOpenCartRequests(onOpen: () => void): void {
  const latest = useRef(onOpen);
  latest.current = onOpen;
  useEffect(() => {
    const handler = () => latest.current();
    window.addEventListener(OPEN_CART_EVENT, handler);
    return () => window.removeEventListener(OPEN_CART_EVENT, handler);
  }, []);
}

"use client";

import type { ReactNode } from "react";
import { setOwnDomainMode } from "@/lib/utils/storePath";

interface StoreDomainModeProps {
  ownDomain: boolean;
  children: ReactNode;
}

/**
 * Tells storePath() in the browser whether this store is on its own domain.
 * Wraps the store layout and sets the mode during its own render (not in an
 * effect), which React runs before rendering the children, so every link
 * below it, during hydration too, already uses the right form. It is the same value for the
 * whole tab, so setting it more than once is harmless.
 */
export function StoreDomainMode({ ownDomain, children }: StoreDomainModeProps) {
  setOwnDomainMode(ownDomain);
  return <>{children}</>;
}

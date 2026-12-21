"use client";

import type { ReactNode } from "react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

interface CartFreeDeliveryBarProps {
  subtotal: number;
  /** The store's free-delivery amount; nothing is drawn when 0. */
  threshold: number;
  currency: ReactNode;
}

/** "Add ৳X more for free delivery" with a progress bar, shown above the cart's checkout button. */
export function CartFreeDeliveryBar({ subtotal, threshold, currency }: CartFreeDeliveryBarProps) {
  const t = useTranslation();
  const n = useLocalNum();
  if (threshold <= 0) return null;

  const left = threshold - subtotal;
  const money = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;
  const text = left > 0 ? t.home.offerAddMore.replace("{amount}", money(left)) : `🎉 ${t.home.offerGotFree}`;

  return (
    <div className="mb-3">
      <p className="mb-1.5 text-[13.5px]" aria-live="polite">
        {text}
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className="h-full w-full origin-left rounded-full bg-linear-to-r from-primary-hover to-primary transition-transform duration-500"
          style={{ transform: `scaleX(${Math.min(1, Math.max(0, subtotal / threshold))})` }}
        />
      </div>
    </div>
  );
}

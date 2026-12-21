"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useCartSubtotal } from "@/lib/hook/useCartSubtotal";
import { openCartDrawer } from "@/lib/utils/cartDrawerEvent";

interface StickyCartBarProps {
  storeSlug: string;
  freeShippingThreshold?: number | null;
  currency: ReactNode;
}

/** Lifts the WhatsApp chat button and the coupon wheel button clear of the bar while the bar shows. */
const LIFT_WHATSAPP_CSS = "html[data-cart-bar] .wa-fab,html[data-cart-bar] .wheel-fab{bottom:6.25rem}";

/**
 * The floating cart bar of the home page: a dark rounded bar that rises from
 * the bottom once the cart has something in it. Left: the total, the item
 * count, a thin free-delivery progress line and one line saying what is
 * missing. Right: Cart (opens the drawer; hidden on phones, where the header
 * icon does the same) and Checkout. The page gets a spacer underneath while
 * the bar shows so the last row of products is never hidden behind it.
 */
export function StickyCartBar({ storeSlug, freeShippingThreshold, currency }: StickyCartBarProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const router = useRouter();
  const { subtotal, count } = useCartSubtotal(storeSlug);
  // The saved cart is read before the first paint, so show nothing until hydration.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const visible = hydrated && count > 0;

  useEffect(() => {
    if (!visible) return;
    document.documentElement.dataset.cartBar = "1";
    return () => {
      delete document.documentElement.dataset.cartBar;
    };
  }, [visible]);

  const threshold = freeShippingThreshold && freeShippingThreshold > 0 ? freeShippingThreshold : 0;
  const left = threshold - subtotal;
  const pct = threshold ? Math.min(1, subtotal / threshold) : 0;
  const money = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;
  const itemsText = count === 1 ? t.home.barItemsOne : t.home.barItems.replace("{n}", n(count));
  const message =
    !threshold || subtotal <= 0 ? "" : left > 0 ? t.home.offerAddMore.replace("{amount}", money(left)) : t.home.offerGotFree;

  return (
    <>
      <style>{LIFT_WHATSAPP_CSS}</style>
      {visible && <div aria-hidden className="h-28" />}
      <div
        aria-hidden={!visible}
        inert={!visible}
        // Position, size and colours are inline so a stale stylesheet can never leave the bar
        // unstyled at the very end of the page, where it would look like it is missing.
        className="items-center gap-2.5 rounded-[18px] sm:rounded-[20px] py-2 pl-3.5 pr-2 sm:py-2.5 sm:pl-4 sm:pr-2.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.5)]"
        style={{
          position: "fixed",
          bottom: "max(10px, env(safe-area-inset-bottom))",
          left: "50%",
          zIndex: 50,
          display: "flex",
          width: "min(580px, calc(100% - 24px))",
          background: "#1c1917",
          color: "#fff",
          transform: visible ? "translate(-50%, 0)" : "translate(-50%, 150%)",
          visibility: visible ? "visible" : "hidden",
          transition: "transform 400ms cubic-bezier(0.2,0.9,0.3,1.1), visibility 400ms",
        }}
      >
        <div className="min-w-0 flex-1 text-[13px] leading-snug">
          <p data-cart-target="">
            <b className="text-[17px] tabular-nums">{money(subtotal)}</b> · <span>{itemsText}</span>
          </p>
          {threshold > 0 && (
            <>
              <span aria-hidden className="mt-1.25 mb-0.75 block h-1.25 overflow-hidden rounded-full bg-white/20">
                <span
                  className="block h-full w-full origin-left rounded-full bg-linear-to-r from-orange-400 to-red-500 transition-transform duration-500"
                  style={{ transform: `scaleX(${pct})` }}
                />
              </span>
              <span className="block truncate text-xs opacity-80" aria-live="polite">
                {message}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          onClick={openCartDrawer}
          className="hidden sm:inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border bg-white px-4 text-sm font-bold text-stone-900 active:scale-95 transition-transform"
        >
          {t.home.barCart}
        </button>
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          onClick={() => router.push(`/${storeSlug}/checkout`)}
          style={{
            background: "linear-gradient(90deg,var(--primary),var(--primary-hover))",
            color: "var(--primary-foreground)",
            boxShadow: "0 8px 22px -8px var(--primary)",
          }}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-4 text-sm font-bold active:scale-95 transition-transform"
        >
          {t.home.barCheckout} →
        </button>
      </div>
    </>
  );
}

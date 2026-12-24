"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useCartItems } from "@/lib/hook/useCartItems";
import useCartStore from "@/lib/store/cartStore";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { fill, fillNode } from "./utils";

interface StickyCartBarProps {
  storeSlug: string;
  currency: ReactNode;
  /** The store's free delivery amount; null or 0 when it has none. */
  freeShippingThreshold: number | null | undefined;
}

const noopSubscribe = () => () => {};

/**
 * Bar at the bottom of the screen while this store's cart has something in
 * it: the total, how much more gets free delivery, and checkout one tap away.
 * Leaves the bottom-right corner to the WhatsApp button.
 */
export function StickyCartBar(props: StickyCartBarProps) {
  // The saved cart lives in the browser, so nothing renders until hydration.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const count = useCartStore((s) =>
    s.cart.reduce((sum, item) => (item.storeSlug === props.storeSlug ? sum + item.quantity : sum), 0),
  );
  if (!hydrated || count === 0) return null;
  return <CartBarInner {...props} count={count} />;
}

function CartBarInner({ storeSlug, currency, freeShippingThreshold, count }: StickyCartBarProps & { count: number }) {
  const t = useTranslation();
  const n = useLocalNum();
  const { calculations, loading } = useCartItems(storeSlug);
  const total = calculations.totalPrice;
  const threshold = freeShippingThreshold && freeShippingThreshold > 0 ? freeShippingThreshold : null;
  const left = threshold ? Math.max(0, threshold - total) : 0;
  const pct = threshold ? Math.min(100, (total / threshold) * 100) : 100;
  const money = (v: number) => (
    <>
      {currency}
      {n(Math.round(v).toLocaleString())}
    </>
  );

  return (
    <div className="fixed bottom-3 left-3 right-20 z-40 mx-auto flex max-w-xl items-center gap-2.5 rounded-[20px] bg-stone-900 py-2 pl-4 pr-2 text-white shadow-[0_18px_40px_-12px_rgba(0,0,0,0.5)] animate-in slide-in-from-bottom-8 duration-300 sm:bottom-4 sm:right-3">
      <div className="min-w-0 flex-1 text-[13px] leading-snug">
        <p>
          <b className="text-[17px] tabular-nums">{loading && total === 0 ? "…" : money(total)}</b>
          {" · "}
          {count === 1 ? t.storeLanding.itemCountOne : fill(t.storeLanding.itemCount, { n: n(count) })}
        </p>
        {threshold && (
          <>
            <div className="my-1 h-1.25 overflow-hidden rounded-full bg-white/20">
              <i
                className="block h-full rounded-full bg-linear-to-r from-primary-hover to-primary transition-[width] duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="truncate text-xs opacity-80">
              {left > 0 ? fillNode(t.storeLanding.addMore, { amount: money(left) }) : `🎉 ${t.storeLanding.gotFree}`}
            </p>
          </>
        )}
      </div>
      <Link
        href={`${storeBase(storeSlug)}/checkout`}
        className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-linear-to-r from-primary to-primary-hover px-4 text-sm font-bold text-primary-foreground transition-transform active:scale-95"
      >
        {t.storeLanding.checkout} →
      </Link>
    </div>
  );
}

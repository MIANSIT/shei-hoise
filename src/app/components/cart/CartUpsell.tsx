"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import useCartStore from "@/lib/store/cartStore";
import { clientGetProducts } from "@/lib/queries/products/clientGetProducts";
import { ProductImage } from "@/app/components/products/ProductImage";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import { getProductImageUrl, getStockLeft, getUnitPricing, needsConfiguration } from "@/app/components/storefront/home/homeProduct";

interface CartUpsellProps {
  storeSlug: string;
  /** Products already in the cart; they are never suggested. */
  cartProductIds: ReadonlySet<string>;
  subtotal: number;
  /** The store's free-delivery amount, 0 for none. */
  threshold: number;
  currency: ReactNode;
}

/** How many of the store's products are looked at when choosing a suggestion. */
const CANDIDATE_COUNT = 12;
/** A suggestion may cost up to this much more than what is still missing for free delivery. */
const OVERSHOOT = 400;

/**
 * One "Add this too?" suggestion at the foot of the cart. Candidates are the
 * store's own products that can be added without a choice (no variants) and
 * are in stock. While free delivery is still missing, the price closest to
 * what is missing wins and the card says it would unlock free delivery;
 * with no free-delivery amount, or once it is reached, the cheapest add-on is
 * offered. Shows nothing when no product fits.
 */
export function CartUpsell({ storeSlug, cartProductIds, subtotal, threshold, currency }: CartUpsellProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const addToCart = useCartStore((s) => s.addToCart);
  const [candidates, setCandidates] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const { products } = await clientGetProducts(storeSlug, 1, CANDIDATE_COUNT, undefined, undefined, "newest");
        if (!cancelled) setCandidates(products);
      } catch {
        // No suggestion is fine; the cart works without one.
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  const left = threshold > 0 ? threshold - subtotal : 0;

  const pick = useMemo(() => {
    const options = candidates
      .filter((p) => !cartProductIds.has(p.id) && !needsConfiguration(p) && (getStockLeft(p) ?? 0) > 0)
      .map((p) => ({ product: p, price: getUnitPricing(p).price }))
      .filter((o) => left <= 0 || o.price <= left + OVERSHOOT);
    if (options.length === 0) return null;
    const target = left > 0 ? left : 0;
    return options.sort((a, b) => Math.abs(a.price - target) - Math.abs(b.price - target))[0];
  }, [candidates, cartProductIds, left]);

  if (!pick) return null;
  const { product, price } = pick;
  const unlocksFree = left > 0 && price >= left;

  return (
    <div className="mt-3.5 flex items-center gap-3 rounded-2xl bg-primary/10 p-3 text-[13.5px] leading-snug">
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-muted">
        <ProductImage src={getProductImageUrl(product)} alt="" sizes="48px" />
      </div>
      <p className="min-w-0 flex-1">
        <b className="block">{t.cart.upsellTitle}</b>
        <span className="line-clamp-2">
          {product.name} · {currency}
          {n(Math.round(price).toLocaleString("en-IN"))}
        </span>
        {unlocksFree && <small className="block font-semibold text-emerald-600">{t.cart.upsellFreeDelivery}</small>}
      </p>
      <button
        type="button"
        onClick={() => addToCart({ productId: product.id, storeSlug, quantity: 1, variantId: null })}
        className="min-h-9.5 shrink-0 rounded-[10px] bg-foreground px-3 text-[13px] font-bold whitespace-nowrap text-background active:scale-95 transition-transform"
      >
        {t.cart.upsellAdd}
      </button>
    </div>
  );
}

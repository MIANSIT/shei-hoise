"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ShoppingBag } from "lucide-react";
import { ProductImage } from "@/app/components/products/ProductImage";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import { computeTogetherDiscount, type TogetherSet } from "@/lib/types/togetherSet";
import { flyToCart } from "@/lib/utils/flyToCart";
import type { HomeTogetherSet } from "@/lib/queries/storefront/togetherSets/getHomeTogetherSets";
import { getProductImageUrl, getUnitPricing, isVariantInStock } from "./homeProduct";

export interface TogetherPick {
  product: Product;
  variantId: string | null;
}

interface TogetherSectionProps {
  sets: HomeTogetherSet[];
  currency: ReactNode;
  isProductInStock: (p: Product) => boolean;
  /** Adds every ticked product to the cart in one go. */
  onAddMany: (picks: TogetherPick[]) => void;
}

interface Candidate extends TogetherPick {
  label: string;
  image: string | null;
  price: number;
  originalPrice: number;
}

/**
 * "Better together": the sets the owner made. The shopper ticks the products
 * they want, sees the price update, and once they tick enough, the set's real
 * discount. That discount is an auto-apply coupon, so the cart and checkout
 * show and charge exactly what this shows. A product with options is added in
 * its first option that is in stock, and that option is shown.
 */
export function TogetherSection({ sets, currency, isProductInStock, onAddMany }: TogetherSectionProps) {
  const t = useTranslation();
  if (sets.length === 0) return null;
  return (
    <section className="py-5 sm:py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-4">
          <h2 className="text-[21px] sm:text-[26px] font-bold leading-tight tracking-tight">{t.home.bundleBuildTitle}</h2>
          <p className="mt-0.5 text-[13.5px] sm:text-[14.5px] text-muted-foreground">{t.home.bundleBuildSub}</p>
        </div>
        <div className="space-y-4">
          {sets.map((entry) => (
            <TogetherSetCard
              key={entry.set.id}
              set={entry.set}
              products={entry.products}
              showName={sets.length > 1}
              currency={currency}
              isProductInStock={isProductInStock}
              onAddMany={onAddMany}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

interface TogetherSetCardProps {
  set: TogetherSet;
  products: Product[];
  showName: boolean;
  currency: ReactNode;
  isProductInStock: (p: Product) => boolean;
  onAddMany: (picks: TogetherPick[]) => void;
}

function TogetherSetCard({ set, products, showName, currency, isProductInStock, onAddMany }: TogetherSetCardProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const rowRef = useRef<HTMLDivElement>(null);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [justAdded, setJustAdded] = useState(false);

  const candidates = useMemo<Candidate[]>(() => {
    const out: Candidate[] = [];
    for (const product of products) {
      if (!isProductInStock(product)) continue;
      const variant = (product.variants ?? []).find(isVariantInStock) ?? null;
      if ((product.variants?.length ?? 0) > 0 && !variant) continue;
      const pricing = getUnitPricing(product, variant);
      out.push({
        product,
        variantId: variant?.id ?? null,
        label: variant ? `${product.name} · ${variant.variant_name}` : product.name,
        image: getProductImageUrl(product),
        price: pricing.price,
        originalPrice: pricing.originalPrice,
      });
    }
    return out;
  }, [products, isProductInStock]);

  // Fewer buyable products than the shopper must take: the offer cannot be earned, so hide the card.
  if (candidates.length < Math.max(2, set.min_items)) return null;

  const chosen = candidates.filter((c) => !unticked.has(c.product.id));
  const amount = chosen.reduce((sum, c) => sum + c.price, 0);
  const original = chosen.reduce((sum, c) => sum + c.originalPrice, 0);
  const discount = computeTogetherDiscount(set, amount, chosen.length);
  const total = amount - discount;
  const saving = original - total;
  const fmt = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;
  const offerValue = set.discount_type === "percentage" ? `${n(set.discount_value)}%` : fmt(set.discount_value);
  const offerText = (discount > 0 ? t.home.togetherOfferApplied : t.home.togetherOffer)
    .replace("{n}", n(set.min_items))
    .replace("{value}", offerValue);

  const toggle = (id: string) =>
    setUnticked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleAddAll = () => {
    onAddMany(chosen.map(({ product, variantId }) => ({ product, variantId })));
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
    requestAnimationFrame(() => flyToCart(rowRef.current, chosen[0]?.image ?? null));
  };

  return (
    <div className="grid items-center gap-4 rounded-3xl border border-border bg-card p-3.5 sm:p-5 lg:grid-cols-[1fr_290px] lg:gap-5">
      <div>
        {showName && <h3 className="mb-2 text-base font-bold">{set.name}</h3>}
        <div ref={rowRef} className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {candidates.map((c) => {
            const on = !unticked.has(c.product.id);
            return (
              <label
                key={c.product.id}
                className={`relative flex cursor-pointer flex-col rounded-2xl border-2 p-2 text-center text-[13px] leading-snug transition-colors ${
                  on ? "border-primary bg-primary/5" : "border-border bg-card opacity-60"
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(c.product.id)}
                  className="absolute right-2 top-2 z-10 h-5 w-5 accent-primary"
                />
                <span className="relative block aspect-square overflow-hidden rounded-xl bg-muted">
                  <ProductImage src={c.image} alt="" className="object-cover" sizes="(min-width: 640px) 160px, 45vw" />
                </span>
                <span className="mt-2 line-clamp-2 min-h-[2.6em] font-medium">{c.label}</span>
                <b className="mt-0.5 tabular-nums">{fmt(c.price)}</b>
              </label>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl bg-primary/5 p-4">
        <p className="text-[13.5px] text-muted-foreground" aria-live="polite">
          {t.home.bundleBuildCount.replace("{n}", n(chosen.length))}
        </p>
        <p className="flex flex-wrap items-baseline gap-2 text-[28px] font-bold tabular-nums">
          {fmt(total)}
          {saving > 0 && <s className="text-[15px] font-normal text-muted-foreground">{fmt(original)}</s>}
        </p>
        <p className={`text-[14px] font-bold ${discount > 0 ? "text-emerald-600" : "text-primary"}`}>{offerText}</p>
        {saving > 0 && (
          <p className="text-[13px] font-semibold text-emerald-600">{t.home.bundleBuildSave.replace("{amount}", fmt(saving))}</p>
        )}
        <button
          type="button"
          onClick={handleAddAll}
          disabled={chosen.length === 0}
          className={`mt-3 flex min-h-11.5 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold text-primary-foreground transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
            justAdded ? "bg-emerald-600" : "bg-linear-to-r from-primary to-primary-hover"
          }`}
        >
          {justAdded ? <Check className="h-4 w-4" aria-hidden /> : <ShoppingBag className="h-4 w-4" aria-hidden />}
          {justAdded ? t.home.bundleBuildAdded : t.home.bundleBuildAddAll}
        </button>
      </div>
    </div>
  );
}

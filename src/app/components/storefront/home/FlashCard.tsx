"use client";

import { memo, useRef, useState, type ReactNode } from "react";
import { Check, Eye, Loader2 } from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { ProductImage } from "@/app/components/products/ProductImage";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import { flyToCart } from "@/lib/utils/flyToCart";
import { getProductImageUrl, getTotalStockLeft, getUnitPricing, needsConfiguration } from "./homeProduct";

interface FlashCardProps {
  product: Product;
  storeSlug: string;
  currency: ReactNode;
  inStock: boolean;
  isAdding: boolean;
  /** Units sold since the sale began; 0 or missing hides the "% sold" bar. */
  soldUnits: number;
  onAddToCart: (product: Product, variantId?: string | null) => void;
}

/**
 * Compact card of the dark flash-sale box: picture with the discount badge,
 * name, price, a "% sold" bar and an add button. The bar shows only real
 * numbers: units sold since the sale began against sold plus what is left.
 */
export const FlashCard = memo(function FlashCard({
  product,
  storeSlug,
  currency,
  inStock,
  isAdding,
  soldUnits,
  onAddToCart,
}: FlashCardProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [justAdded, setJustAdded] = useState(false);
  const imageRef = useRef<HTMLDivElement>(null);

  const pricing = getUnitPricing(product);
  const url = getProductImageUrl(product);
  const href = `/${storeSlug}/product/${product.slug}`;
  const fmt = (v: number) => `${currency}${n(Number(v).toLocaleString("en-IN"))}`;
  const left = getTotalStockLeft(product);
  const soldPct =
    soldUnits > 0 && left !== null && soldUnits + left > 0 ? Math.min(100, Math.round((soldUnits / (soldUnits + left)) * 100)) : null;
  const chooses = needsConfiguration(product);

  const handleAdd = () => {
    onAddToCart(product, null);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1300);
    requestAnimationFrame(() => flyToCart(imageRef.current, url));
  };

  const buttonClass =
    "mt-2.5 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold text-white transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <article className="flex h-full flex-col rounded-[18px] bg-white p-2.5 text-stone-900">
      <div ref={imageRef} className="relative">
        <HoverPrefetchLink href={href} aria-label={product.name} className="relative block aspect-square overflow-hidden rounded-[14px] bg-stone-100">
          <ProductImage src={url} alt={product.name} className="object-cover" sizes="208px" />
          {pricing.hasDiscount && (
            <span className="absolute left-2 top-2 rounded-full bg-primary px-2 text-[11.5px] font-bold leading-[1.7] text-primary-foreground">
              -{n(pricing.discountPct)}%
            </span>
          )}
        </HoverPrefetchLink>
      </div>

      <HoverPrefetchLink href={href}>
        <h3 className="mt-2 min-h-[2.8em] text-[14px] font-semibold leading-snug line-clamp-2">{product.name}</h3>
      </HoverPrefetchLink>

      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-base font-bold tabular-nums">{fmt(pricing.price)}</span>
        {pricing.hasDiscount && <s className="text-[12.5px] text-stone-500 tabular-nums">{fmt(pricing.originalPrice)}</s>}
      </div>

      <div className="mt-auto min-h-9 pt-1.5 text-[12px] font-semibold text-stone-600">
        {soldPct !== null && (
          <>
            {t.home.flashSoldPct.replace("{pct}", n(soldPct))}
            <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-200">
              <span className="block h-full rounded-full bg-linear-to-r from-orange-400 to-red-500" style={{ width: `${soldPct}%` }} />
            </span>
          </>
        )}
      </div>

      {chooses ? (
        <HoverPrefetchLink href={href} className={`${buttonClass} bg-stone-900`}>
          <Eye className="h-4 w-4" aria-hidden />
          {t.card.viewOptions}
        </HoverPrefetchLink>
      ) : (
        <button type="button" onClick={handleAdd} disabled={!inStock || isAdding} className={`${buttonClass} ${justAdded ? "bg-emerald-600" : "bg-stone-900"}`}>
          {isAdding ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : justAdded ? <Check className="h-4 w-4" aria-hidden /> : null}
          {!inStock ? t.home.outOfStock : justAdded ? t.home.addedShort : t.home.addToCart}
        </button>
      )}
    </article>
  );
});

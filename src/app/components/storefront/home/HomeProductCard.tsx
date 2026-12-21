"use client";

import { memo, useRef, useState, type ReactNode } from "react";
import { flyToCart } from "@/lib/utils/flyToCart";
import { Check, Eye, Loader2, ShoppingBag } from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { ProductImage } from "@/app/components/products/ProductImage";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import {
  LOW_STOCK_AT,
  getProductImageUrl,
  getStockLeft,
  getUnitPricing,
  isVariantInStock,
} from "./homeProduct";

interface HomeProductCardProps {
  product: Product;
  storeSlug: string;
  currency: ReactNode;
  isBestSeller: boolean;
  inStock: boolean;
  isAdding: boolean;
  onAddToCart: (product: Product, variantId?: string | null) => void;
  /** Opens the quick view; the button is left out when not given. */
  onQuickView?: (product: Product) => void;
}

/** Chips shown before the rest are left to the product page. */
const MAX_CHIPS = 4;
/** How long the button says "Added" after a tap. */
const ADDED_FLASH_MS = 1300;

/**
 * Product card of the "Picked for you" grid. A product with variants shows
 * them as chips, so the shopper picks a size or colour and adds to the cart
 * without opening the product page. A bundle with slot choices still opens
 * its page. The button always sits on the card's bottom edge so a row lines up.
 */
export const HomeProductCard = memo(function HomeProductCard({
  product,
  storeSlug,
  currency,
  isBestSeller,
  inStock,
  isAdding,
  onAddToCart,
  onQuickView,
}: HomeProductCardProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const variants = product.variants ?? [];
  const firstBuyable = variants.find(isVariantInStock) ?? variants[0];
  const [variantId, setVariantId] = useState<string | null>(firstBuyable?.id ?? null);
  const [justAdded, setJustAdded] = useState(false);
  const imageRef = useRef<HTMLDivElement>(null);

  const selected = variants.find((v) => v.id === variantId) ?? firstBuyable;
  const pricing = getUnitPricing(product, selected);
  const url = getProductImageUrl(product);
  const href = `/${storeSlug}/product/${product.slug}`;
  const fmt = (v: number) => `${currency}${n(Number(v).toLocaleString("en-IN"))}`;

  const bundleNeedsChoice = product.product_type === "bundle" && product.bundle_has_options === true;
  const canBuyHere = !bundleNeedsChoice;
  const optionInStock = selected ? isVariantInStock(selected) : inStock;
  const stockLeft = getStockLeft(product, selected);
  const lowStock = optionInStock && stockLeft !== null && stockLeft > 0 && stockLeft <= LOW_STOCK_AT;

  const handleAdd = () => {
    onAddToCart(product, selected?.id ?? null);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), ADDED_FLASH_MS);
    // After the "Added" state has painted: the picture flies from the card to the cart.
    requestAnimationFrame(() => flyToCart(imageRef.current, url));
  };

  return (
    <article className="group flex flex-col rounded-[20px] border border-border bg-card p-2 sm:p-2.5 transition-shadow duration-300 hover:shadow-xl">
      <div ref={imageRef} className="relative">
      <HoverPrefetchLink
        href={href}
        className="relative block aspect-square overflow-hidden rounded-2xl bg-muted"
        aria-label={product.name}
      >
        <ProductImage
          src={url}
          alt={product.name}
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          sizes="(min-width: 1024px) 25vw, 50vw"
        />
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {pricing.hasDiscount && (
            <span className="rounded-full bg-primary px-2 text-[11px] sm:text-[11.5px] font-bold leading-[1.7] text-primary-foreground">
              -{n(pricing.discountPct)}%
            </span>
          )}
          {isBestSeller && (
            <span className="rounded-full bg-foreground px-2 text-[11px] sm:text-[11.5px] font-bold leading-[1.7] text-background">
              {t.home.filterBest}
            </span>
          )}
          {!inStock && (
            <span className="rounded-full bg-foreground/80 px-2 text-[11px] sm:text-[11.5px] font-bold leading-[1.7] text-background">
              {t.home.soldOut}
            </span>
          )}
        </div>
      </HoverPrefetchLink>
      {onQuickView && (
        <button
          type="button"
          onClick={() => onQuickView(product)}
          className="absolute bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-white/95 px-3 py-1.5 text-[12px] sm:text-[13px] font-bold text-stone-900 shadow-md transition-opacity focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden />
          {t.home.quickView}
        </button>
      )}
      </div>

      <div className="flex flex-1 flex-col px-0.5 pt-2.5">
        <HoverPrefetchLink href={href}>
          <h3 className="min-h-[2.8em] text-[13.5px] sm:text-[15px] font-semibold leading-snug line-clamp-2">{product.name}</h3>
        </HoverPrefetchLink>

        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-base sm:text-[17px] font-bold tabular-nums">{fmt(pricing.price)}</span>
          {pricing.hasDiscount && (
            <s className="text-[12.5px] text-muted-foreground tabular-nums">{fmt(pricing.originalPrice)}</s>
          )}
        </div>

        <p className="min-h-[1.5em] text-[12px] sm:text-[12.5px] font-semibold text-amber-700 dark:text-amber-400">
          {lowStock ? t.home.onlyLeft.replace("{n}", n(stockLeft)) : ""}
        </p>

        {variants.length > 0 && (
          <div role="group" aria-label={t.home.sizeLabel} className="my-2 flex flex-wrap gap-1.5">
            {variants.slice(0, MAX_CHIPS).map((v) => {
              const ok = isVariantInStock(v);
              const on = v.id === selected?.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={!ok}
                  aria-pressed={on}
                  onClick={() => setVariantId(v.id)}
                  className={`min-h-8 min-w-9 rounded-[9px] border-[1.5px] px-2 text-[11.5px] sm:text-[12.5px] font-semibold transition-colors disabled:opacity-40 disabled:line-through ${
                    on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card"
                  }`}
                >
                  {v.variant_name}
                </button>
              );
            })}
            {variants.length > MAX_CHIPS && (
              <HoverPrefetchLink
                href={href}
                className="inline-flex min-h-8 items-center rounded-[9px] border-[1.5px] border-border px-2 text-[11.5px] sm:text-[12.5px] font-semibold text-muted-foreground"
              >
                +{n(variants.length - MAX_CHIPS)}
              </HoverPrefetchLink>
            )}
          </div>
        )}

        <div className="mt-auto pt-2">
          {canBuyHere ? (
            <button
              type="button"
              onClick={handleAdd}
              disabled={!optionInStock || isAdding}
              className={`flex min-h-10 sm:min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] sm:text-sm font-bold text-primary-foreground transition-colors active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
                justAdded ? "bg-emerald-600" : "bg-linear-to-r from-primary to-primary-hover"
              }`}
            >
              {isAdding ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : justAdded ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <ShoppingBag className="hidden sm:block h-4 w-4" aria-hidden />
              )}
              {!optionInStock ? t.home.outOfStock : justAdded ? t.home.addedShort : t.home.addToCart}
            </button>
          ) : (
            <HoverPrefetchLink
              href={href}
              className="flex min-h-10 sm:min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-linear-to-r from-primary to-primary-hover text-[13px] sm:text-sm font-bold text-primary-foreground active:scale-[0.98]"
            >
              <Eye className="h-4 w-4" aria-hidden />
              {t.card.viewOptions}
            </HoverPrefetchLink>
          )}
        </div>
      </div>
    </article>
  );
});

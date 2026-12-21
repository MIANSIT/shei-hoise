"use client";

import { useState, type ReactNode } from "react";
import { Loader2, ShoppingBag, Eye, Zap } from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import { Countdown } from "./Countdown";
import { HeroRing } from "./HeroRing";
import { getProductImageUrl, getUnitPricing, needsConfiguration } from "./homeProduct";
import { flyToCart } from "@/lib/utils/flyToCart";

interface HomeHeroProps {
  storeSlug: string;
  storeName: string;
  /** A line under the store name; the owner's short description when there is one. */
  tagline: string | null;
  /** First lines of the store's description. */
  blurb: string | null;
  /** 3 to 6 products with pictures, shown on the ring. */
  ringProducts: Product[];
  /** The soonest-ending flash sale, for the countdown. */
  offerEndsAt: string | null;
  hasFlashSale: boolean;
  /** Where "Shop now" goes: the flash sale section when there is one. */
  primaryHref: string;
  /** Up to three short trust lines the store can really stand behind. */
  trustLines: string[];
  currency: ReactNode;
  loadingProductId: string | null;
  isProductInStock: (p: Product) => boolean;
  onAddToCart: (p: Product) => void;
}

/**
 * First screen of the home page: what the store offers, when the offer ends
 * (from a real flash sale, never invented), two buttons, and a turning ring of
 * the store's own products with the facing product's price and an add button.
 * The headline is a paragraph, not an H1: the page's H1 is the store name,
 * rendered once by the page.
 */
export function HomeHero({
  storeSlug,
  storeName,
  tagline,
  blurb,
  ringProducts,
  offerEndsAt,
  hasFlashSale,
  primaryHref,
  trustLines,
  currency,
  loadingProductId,
  isProductInStock,
  onAddToCart,
}: HomeHeroProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [frontIdx, setFrontIdx] = useState(0);
  const front = ringProducts[frontIdx] ?? ringProducts[0];

  const pricing = front ? getUnitPricing(front) : null;
  const configure = front ? needsConfiguration(front) : false;
  const inStock = front ? isProductInStock(front) : false;
  const busy = front ? loadingProductId === front.id : false;
  const fmt = (v: number) => `${currency}${n(Number(v).toLocaleString("en-IN"))}`;

  return (
    <section className="relative overflow-hidden bg-[radial-gradient(900px_380px_at_85%_10%,color-mix(in_oklab,var(--primary)_10%,transparent),transparent)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-1 lg:gap-6 items-center pt-5 pb-4 sm:pt-8 sm:pb-7">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-3 py-1 text-[13.5px] font-bold">
            {hasFlashSale && <Zap className="h-3.5 w-3.5 fill-current" aria-hidden />}
            {hasFlashSale ? t.home.heroChipFlash : t.home.heroChipWelcome}
          </span>

          <p className="mt-3.5 mb-2 text-[30px] sm:text-5xl lg:text-[54px] font-bold leading-[1.15] tracking-tight text-foreground">
            <span className="line-clamp-2">{storeName},</span>
            <span className="mt-1 block pb-[0.08em] bg-linear-to-r from-primary to-primary-hover bg-clip-text text-transparent line-clamp-2">
              {tagline ?? t.home.heroTagline}
            </span>
          </p>

          {blurb && (
            <p className="text-[15px] sm:text-[17px] text-muted-foreground max-w-[470px] leading-relaxed line-clamp-3">
              {blurb}
            </p>
          )}

          {offerEndsAt && <Countdown endsAt={offerEndsAt} label={t.home.endsIn} tone="dark" className="mt-4 text-muted-foreground" />}

          <div className="mt-5 flex flex-wrap gap-2.5">
            <HoverPrefetchLink
              href={primaryHref}
              className="flex-1 sm:flex-none inline-flex items-center justify-center min-h-11.5 px-6 rounded-full bg-linear-to-r from-primary to-primary-hover text-primary-foreground font-bold text-[15px] shadow-lg shadow-primary/30 active:scale-95 transition-transform"
            >
              {t.home.heroShopNow} →
            </HoverPrefetchLink>
            <HoverPrefetchLink
              href={`/${storeSlug}/shop`}
              className="flex-1 sm:flex-none inline-flex items-center justify-center min-h-11.5 px-6 rounded-full bg-card border-[1.5px] border-border text-foreground font-bold text-[15px] active:scale-95 transition-transform"
            >
              {t.home.heroAllProducts}
            </HoverPrefetchLink>
          </div>

          {trustLines.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] sm:text-sm text-foreground/80">
              {trustLines.map((line) => (
                <li key={line} className="before:content-['✓_'] before:text-emerald-600 before:font-bold">
                  {line}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-2 lg:mt-0">
          <p className="text-center text-[13px] text-muted-foreground">← {t.home.heroDragHint} →</p>
          <HeroRing
            products={ringProducts}
            storeSlug={storeSlug}
            currency={currency}
            onFrontChange={setFrontIdx}
            ariaLabel={t.home.heroRingLabel}
          />
          {front && pricing && (
            <div className="-mt-1 text-center min-h-32" aria-live="polite">
              <h3 className="mx-auto max-w-sm px-2 text-[17px] sm:text-lg font-bold leading-snug line-clamp-2">{front.name}</h3>
              <div className="mt-1 flex items-baseline justify-center gap-2">
                <span className="text-xl font-bold tabular-nums">{fmt(pricing.price)}</span>
                {pricing.hasDiscount && (
                  <span className="text-[13px] text-muted-foreground line-through tabular-nums">{fmt(pricing.originalPrice)}</span>
                )}
              </div>
              {pricing.hasDiscount && (
                <p className="text-[13.5px] font-bold text-emerald-600 dark:text-emerald-400">
                  {t.home.save} {fmt(pricing.originalPrice - pricing.price)}
                </p>
              )}
              {configure ? (
                <HoverPrefetchLink
                  href={`/${storeSlug}/product/${front.slug}`}
                  className="mt-2.5 inline-flex w-full sm:w-auto items-center justify-center gap-2 min-h-10.5 px-6 rounded-full bg-linear-to-r from-primary to-primary-hover text-primary-foreground font-bold text-[15px] active:scale-95 transition-transform"
                >
                  <Eye className="h-4 w-4" aria-hidden />
                  {t.card.viewOptions}
                </HoverPrefetchLink>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    const button = e.currentTarget;
                    onAddToCart(front);
                    requestAnimationFrame(() => flyToCart(button, getProductImageUrl(front)));
                  }}
                  disabled={!inStock || busy}
                  className="mt-2.5 inline-flex w-full sm:w-auto items-center justify-center gap-2 min-h-10.5 px-6 rounded-full bg-linear-to-r from-primary to-primary-hover text-primary-foreground font-bold text-[15px] disabled:opacity-50 active:scale-95 transition-transform"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShoppingBag className="h-4 w-4" aria-hidden />}
                  {inStock ? t.home.addToCart : t.home.outOfStock}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

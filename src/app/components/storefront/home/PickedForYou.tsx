"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { useTranslation } from "@/lib/hook/useTranslation";
import type { Product } from "@/lib/types/product";
import { HomeProductCard } from "./HomeProductCard";
import { getUnitPricing } from "./homeProduct";

type FilterKey = "all" | "best" | "sale";

interface PickedForYouProps {
  storeSlug: string;
  /** Featured (or newest) products followed by best sellers, with no repeats. */
  products: Product[];
  bestSellerIds: ReadonlySet<string>;
  currency: ReactNode;
  loadingProductId: string | null;
  isProductInStock: (p: Product) => boolean;
  onAddToCart: (product: Product, variantId?: string | null) => void;
  onQuickView?: (product: Product) => void;
}

/**
 * The main product grid of the home page, with one-tap filters (all,
 * bestsellers, on sale). A filter appears only when at least one product
 * matches it, so a shopper never taps into an empty list.
 */
export function PickedForYou({
  storeSlug,
  products,
  bestSellerIds,
  currency,
  loadingProductId,
  isProductInStock,
  onAddToCart,
  onQuickView,
}: PickedForYouProps) {
  const t = useTranslation();
  const [filter, setFilter] = useState<FilterKey>("all");

  const { visible, filters } = useMemo(() => {
    const isBest = (p: Product) => bestSellerIds.has(p.id);
    const isSale = (p: Product) => getUnitPricing(p).hasDiscount;
    const available: { key: FilterKey; label: string }[] = [{ key: "all", label: t.home.filterAll }];
    if (products.some(isBest)) available.push({ key: "best", label: t.home.filterBest });
    if (products.some(isSale)) available.push({ key: "sale", label: t.home.filterSale });
    const list = filter === "best" ? products.filter(isBest) : filter === "sale" ? products.filter(isSale) : products;
    return { visible: list, filters: available };
  }, [products, bestSellerIds, filter, t]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[21px] sm:text-[26px] font-bold leading-tight tracking-tight">{t.home.pickedForYou}</h2>
          <p className="mt-0.5 text-[13.5px] sm:text-[14.5px] text-muted-foreground">{t.home.pickedForYouSub}</p>
        </div>
        <HoverPrefetchLink
          href={`/${storeSlug}/shop`}
          className="group inline-flex shrink-0 items-center gap-1 text-[14.5px] font-bold text-primary"
        >
          {t.home.seeAll}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </HoverPrefetchLink>
      </div>

      {filters.length > 1 && (
        <div className="mb-4 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`min-h-9.5 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
                filter === f.key ? "border-foreground bg-foreground text-background" : "border-border bg-card"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {visible.length > 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {visible.map((product) => (
            <HomeProductCard
              key={product.id}
              product={product}
              storeSlug={storeSlug}
              currency={currency}
              isBestSeller={bestSellerIds.has(product.id)}
              inStock={isProductInStock(product)}
              isAdding={loadingProductId === product.id}
              onAddToCart={onAddToCart}
              onQuickView={onQuickView}
            />
          ))}
        </div>
      ) : (
        <p className="py-8 text-center text-muted-foreground">{t.home.noMatch}</p>
      )}
    </div>
  );
}

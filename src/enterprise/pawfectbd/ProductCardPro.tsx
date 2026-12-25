"use client";

import { memo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Check, Eye, Loader2, ShoppingBag, Tag } from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { ProductImage } from "@/app/components/products/ProductImage";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product, ProductVariant } from "@/lib/types/product";
import { fill, fillNode, isAvailable, needsProductPage, priceOf, productHref, stockOf } from "./utils";

/** Show "only N left" at or below this stock. */
const LOW_STOCK = 8;
/** Variant chips shown on the card before a "+N more" link. */
const MAX_CHIPS = 4;

export type AddToCartHandler = (product: Product, variant: ProductVariant | null) => Promise<boolean>;

interface ProductCardProProps {
  product: Product;
  storeSlug: string;
  currency: ReactNode;
  onAdd: AddToCartHandler;
  /** Narrow card for horizontal rows: no variant chips. */
  compact?: boolean;
}

/**
 * Product card in the Pawfect landing style: picture with a hover swap to
 * the second photo, price, real stock warning, variant chips so a size or
 * flavour can go to the cart from the card, and one full-width button that
 * lines up across a row.
 */
export const ProductCardPro = memo(function ProductCardPro({
  product,
  storeSlug,
  currency,
  onAdd,
  compact = false,
}: ProductCardProProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const cardRef = useRef<HTMLElement>(null);
  const variants = product.variants ?? [];
  const [variantId, setVariantId] = useState<string | null>(
    () => variants.find((v) => stockOf(product, v) > 0)?.id ?? variants[0]?.id ?? null,
  );
  const [state, setState] = useState<"idle" | "adding" | "added">("idle");

  const variant = variants.find((v) => v.id === variantId) ?? null;
  const { price, original, discountPct, bundleSavings } = priceOf(product, variant);
  const available = isAvailable(product, variant);
  const left = product.product_type === "bundle" ? null : stockOf(product, variant);
  const href = productHref(storeSlug, product);
  const mustOpen = needsProductPage(product) || (compact && variants.length > 1);
  const images = product.images ?? [];
  const main = variant?.primary_image?.image_url ?? images[0] ?? product.primary_image?.image_url ?? null;
  const second = !variant?.primary_image && images[1] ? images[1] : null;
  const money = (v: number) => (
    <>
      {currency}
      {n(Number(v).toLocaleString())}
    </>
  );

  const handleAdd = async () => {
    if (state !== "idle") return;
    setState("adding");
    const ok = await onAdd(product, variant);
    setState(ok ? "added" : "idle");
    if (ok) setTimeout(() => setState("idle"), 1300);
  };

  // A light 3D tilt that follows the mouse. Touch screens skip it.
  const tilt = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || !cardRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    cardRef.current.style.transform = `perspective(800px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-4px)`;
  };
  const untilt = () => {
    if (cardRef.current) cardRef.current.style.transform = "";
  };

  return (
    <article
      ref={cardRef}
      onPointerMove={tilt}
      onPointerLeave={untilt}
      className="group flex h-full flex-col rounded-[20px] border border-border bg-card p-2 text-card-foreground transition-[transform,box-shadow] duration-200 ease-out hover:shadow-[0_24px_40px_-22px_rgba(0,0,0,0.35)] motion-reduce:transform-none! sm:p-2.5"
    >
      <HoverPrefetchLink
        href={href}
        className="relative block aspect-square overflow-hidden rounded-2xl bg-muted"
      >
        <ProductImage
          src={main}
          alt={product.name}
          className={`object-cover transition-[opacity,transform] duration-300 ${second ? "group-hover:opacity-0" : "group-hover:scale-105"}`}
          sizes={compact ? "200px" : "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 280px"}
        />
        {second && (
          <ProductImage
            src={second}
            alt=""
            className="scale-95 object-cover opacity-0 transition-[opacity,transform] duration-300 group-hover:scale-100 group-hover:opacity-100"
            sizes={compact ? "200px" : "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 280px"}
          />
        )}
        <span className="absolute left-2 top-2 z-10 flex flex-col items-start gap-1">
          {discountPct > 0 && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold leading-5 text-primary-foreground">
              -{n(discountPct)}%
            </span>
          )}
          {product.product_type === "bundle" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-stone-900 px-2 py-0.5 text-[11px] font-bold leading-5 text-white">
              <Tag className="h-3 w-3" />
              {t.home.bundleTag}
            </span>
          )}
          {!available && (
            <span className="rounded-full bg-stone-900/80 px-2 py-0.5 text-[11px] font-bold leading-5 text-white">
              {t.home.soldOut}
            </span>
          )}
        </span>
      </HoverPrefetchLink>

      <div className="flex flex-1 flex-col px-0.5 pt-2.5">
        <HoverPrefetchLink href={href}>
          <h3 className="line-clamp-2 min-h-[2.8em] text-[13.5px] font-semibold leading-snug sm:text-[15px]">
            {product.name}
          </h3>
        </HoverPrefetchLink>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-base font-bold tabular-nums sm:text-[17px]">
          {money(price)}
          {original > price && (
            <s className="text-xs font-normal text-muted-foreground sm:text-[13px]">{money(original)}</s>
          )}
        </p>
        {bundleSavings > 0 ? (
          <p className="mt-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {fillNode(t.storeLanding.save, { amount: money(bundleSavings) })}
          </p>
        ) : left !== null && left > 0 && left <= LOW_STOCK ? (
          <p className="mt-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
            ⏳ {fill(t.storeLanding.onlyLeft, { n: n(left) })}
          </p>
        ) : null}

        {!compact && variants.length > 1 && (
          <div className="my-2.5 flex flex-wrap gap-1.5" role="group" aria-label={t.card.selectVariant}>
            {variants.slice(0, MAX_CHIPS).map((v) => {
              const on = v.id === variantId;
              const out = stockOf(product, v) <= 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVariantId(v.id)}
                  aria-pressed={on}
                  className={`min-h-8 max-w-full truncate rounded-[9px] border-[1.5px] px-2 text-xs font-semibold transition-colors ${
                    on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card"
                  } ${out ? "line-through opacity-50" : ""}`}
                >
                  {v.variant_name}
                </button>
              );
            })}
            {variants.length > MAX_CHIPS && (
              <HoverPrefetchLink
                href={href}
                className="inline-flex min-h-8 items-center rounded-[9px] px-1.5 text-xs font-semibold text-primary"
              >
                {fill(t.storeLanding.moreOptions, { n: n(variants.length - MAX_CHIPS) })}
              </HoverPrefetchLink>
            )}
          </div>
        )}

        <div className="mt-auto pt-2.5">
          {mustOpen ? (
            <HoverPrefetchLink
              href={href}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-stone-900 text-[13px] font-bold text-white transition-transform active:scale-[0.97] dark:bg-white dark:text-stone-900 sm:min-h-11 sm:text-sm"
            >
              <Eye className="h-4 w-4" />
              {t.card.viewOptions}
            </HoverPrefetchLink>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              disabled={!available || state === "adding"}
              className={`flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-11 sm:text-sm ${
                state === "added"
                  ? "bg-emerald-600 text-white"
                  : "bg-linear-to-r from-primary to-primary-hover text-primary-foreground"
              }`}
            >
              {state === "adding" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : state === "added" ? (
                <Check className="h-4 w-4" />
              ) : (
                <ShoppingBag className="hidden h-4 w-4 sm:block" />
              )}
              {state === "added" ? t.storeLanding.added : available ? t.storeLanding.addToCart : t.home.outOfStock}
            </button>
          )}
        </div>
      </div>
    </article>
  );
});

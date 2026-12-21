"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Minus, Plus, RotateCw, ShoppingBag } from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { ProductImage } from "@/app/components/products/ProductImage";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import { flyToCart } from "@/lib/utils/flyToCart";
import { Countdown } from "./Countdown";
import { HomeDialog } from "./HomeDialog";
import { descriptionToText, getProductImageUrl, getStockLeft, getUnitPricing, isVariantInStock } from "./homeProduct";

/** Most units one tap of the quick view adds. */
const MAX_QTY = 10;

interface QuickViewDialogProps {
  /** The product last opened; kept after closing so the dialog can fade out with its content. */
  product: Product | null;
  open: boolean;
  storeSlug: string;
  currency: ReactNode;
  /** Trust lines the store can stand behind (cash on delivery, returns), shown on the back of the card. */
  trustLines: string[];
  isProductInStock: (p: Product) => boolean;
  onClose: () => void;
  onAddToCart: (product: Product, variantId: string | null, quantity: number) => void;
}

/**
 * Quick look at a product without leaving the home page: the picture (it
 * flips over to show details), the price and when a sale price ends, the
 * option chips, a quantity stepper and the add button. The full page stays one link away.
 */
export function QuickViewDialog({
  product,
  open,
  storeSlug,
  currency,
  trustLines,
  isProductInStock,
  onClose,
  onAddToCart,
}: QuickViewDialogProps) {
  const t = useTranslation();

  return (
    <HomeDialog open={open} onClose={onClose} label={product?.name ?? t.home.quickView}>
      {product && (
        <QuickViewBody
          // A new product starts with a fresh option, quantity and an unflipped card.
          key={product.id}
          product={product}
          storeSlug={storeSlug}
          currency={currency}
          trustLines={trustLines}
          inStock={isProductInStock(product)}
          onClose={onClose}
          onAddToCart={onAddToCart}
        />
      )}
    </HomeDialog>
  );
}

interface QuickViewBodyProps {
  product: Product;
  storeSlug: string;
  currency: ReactNode;
  trustLines: string[];
  inStock: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, variantId: string | null, quantity: number) => void;
}

function QuickViewBody({ product, storeSlug, currency, trustLines, inStock, onClose, onAddToCart }: QuickViewBodyProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const variants = product.variants ?? [];
  const firstBuyable = variants.find(isVariantInStock) ?? variants[0];
  const [variantId, setVariantId] = useState<string | null>(firstBuyable?.id ?? null);
  const [qty, setQty] = useState(1);
  const [flipped, setFlipped] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const imageRef = useRef<HTMLDivElement>(null);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (addedTimer.current) clearTimeout(addedTimer.current);
    },
    [],
  );

  const selected = variants.find((v) => v.id === variantId) ?? firstBuyable;
  const pricing = getUnitPricing(product, selected);
  const url = getProductImageUrl(product);
  const optionInStock = selected ? isVariantInStock(selected) : inStock;
  const stockLeft = getStockLeft(product, selected);
  const maxQty = Math.max(1, Math.min(MAX_QTY, stockLeft ?? MAX_QTY));
  const bundleNeedsChoice = product.product_type === "bundle" && product.bundle_has_options === true;
  const saleEnds = pricing.hasDiscount && product.sale_ends_at && new Date(product.sale_ends_at).getTime() > Date.now() ? product.sale_ends_at : null;
  const fmt = (v: number) => `${currency}${n(Number(v).toLocaleString("en-IN"))}`;
  const description = descriptionToText(product.description);
  const href = `/${storeSlug}/product/${product.slug}`;

  const handleAdd = () => {
    onAddToCart(product, selected?.id ?? null, qty);
    setJustAdded(true);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setJustAdded(false), 1300);
    requestAnimationFrame(() => flyToCart(imageRef.current, url));
  };

  const faceClass = "absolute inset-0 overflow-hidden rounded-2xl backface-hidden";

  return (
    <div className="grid gap-5 p-4 sm:grid-cols-2 sm:gap-6 sm:p-6">
      <div ref={imageRef} className="perspective-[900px]">
        <div
          className="relative aspect-square w-full motion-safe:transition-transform motion-safe:duration-700 transform-3d"
          style={{ transform: flipped ? "rotateY(180deg)" : "none" }}
        >
          <div className={`${faceClass} bg-muted`} aria-hidden={flipped}>
            <ProductImage src={url} alt={product.name} className="object-cover" sizes="(min-width: 640px) 380px, 90vw" />
          </div>
          <div
            className={`${faceClass} flex flex-col justify-center gap-2 border border-border bg-muted/60 p-5 text-[14px] leading-relaxed transform-[rotateY(180deg)]`}
            aria-hidden={!flipped}
          >
            <b className="text-lg">{t.home.quickDetails}</b>
            {description && <p className="line-clamp-5 text-muted-foreground">{description}</p>}
            {variants.length > 0 && (
              <p className="flex gap-1.5">
                <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
                <span>{t.home.quickOptions.replace("{list}", variants.map((v) => v.variant_name).join(" / "))}</span>
              </p>
            )}
            {trustLines.map((line) => (
              <p key={line} className="flex gap-1.5">
                <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
                <span>{line}</span>
              </p>
            ))}
          </div>
        </div>
      </div>

      <div className="min-w-0">
        {pricing.hasDiscount && (
          <span className="inline-flex rounded-full bg-primary/10 px-3 py-0.5 text-[13px] font-bold text-primary">
            {t.home.quickOff.replace("{pct}", n(pricing.discountPct))}
          </span>
        )}
        <h2 className="mt-2 pr-10 text-xl font-bold leading-snug sm:text-2xl">{product.name}</h2>
        <div className="mt-2 flex flex-wrap items-baseline gap-2">
          <span className="text-2xl font-bold tabular-nums">{fmt(pricing.price)}</span>
          {pricing.hasDiscount && <s className="text-muted-foreground tabular-nums">{fmt(pricing.originalPrice)}</s>}
        </div>

        {saleEnds && <Countdown endsAt={saleEnds} label={t.home.quickPriceEnds} tone="dark" className="mt-3" />}

        {variants.length > 0 && (
          <div role="group" aria-label={t.home.sizeLabel} className="mt-4 flex flex-wrap gap-1.5">
            {variants.map((v) => {
              const ok = isVariantInStock(v);
              const on = v.id === selected?.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={!ok}
                  aria-pressed={on}
                  onClick={() => {
                    setVariantId(v.id);
                    setQty(1);
                  }}
                  className={`min-h-9 min-w-10 rounded-[10px] border-[1.5px] px-3 text-[13px] font-semibold transition-colors disabled:opacity-40 disabled:line-through ${
                    on ? "border-primary bg-primary/10 text-primary" : "border-border bg-card"
                  }`}
                >
                  {v.variant_name}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {!bundleNeedsChoice && (
            <div role="group" aria-label={t.home.quickQty} className="inline-flex items-center rounded-full border border-border">
              <button
                type="button"
                aria-label="−"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="grid h-10 w-10 place-items-center disabled:opacity-40"
              >
                <Minus className="h-4 w-4" aria-hidden />
              </button>
              <span className="min-w-6 text-center font-bold tabular-nums" aria-live="polite">
                {n(qty)}
              </span>
              <button
                type="button"
                aria-label="+"
                disabled={qty >= maxQty}
                onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                className="grid h-10 w-10 place-items-center disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
          {bundleNeedsChoice ? (
            <HoverPrefetchLink
              href={href}
              onClick={onClose}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-linear-to-r from-primary to-primary-hover px-5 font-bold text-primary-foreground"
            >
              {t.card.viewOptions}
            </HoverPrefetchLink>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              disabled={!optionInStock}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-5 font-bold text-primary-foreground transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                justAdded ? "bg-emerald-600" : "bg-linear-to-r from-primary to-primary-hover"
              }`}
            >
              {justAdded ? <Check className="h-4 w-4" aria-hidden /> : <ShoppingBag className="h-4 w-4" aria-hidden />}
              {!optionInStock ? t.home.outOfStock : justAdded ? t.home.addedShort : t.home.addToCart}
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted-foreground hover:text-foreground"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden />
            {flipped ? t.home.quickFlipBack : t.home.quickFlip}
          </button>
          <HoverPrefetchLink href={href} onClick={onClose} className="text-[13.5px] font-semibold text-primary underline underline-offset-2">
            {t.home.quickMore}
          </HoverPrefetchLink>
        </div>
      </div>
    </div>
  );
}

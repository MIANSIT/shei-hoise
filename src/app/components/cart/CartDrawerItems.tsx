"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { ProductImage } from "@/app/components/products/ProductImage";
import { getBundleContentsMap } from "@/lib/queries/bundles/getBundleContentsMap";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { CartProductWithDetails } from "@/lib/types/cart";
import type { BundleItem } from "@/lib/types/product";

type Selections = Record<string, string> | null;

interface CartDrawerItemsProps {
  items: CartProductWithDetails[];
  currency: ReactNode;
  onQuantityChange: (productId: string, variantId: string | null, quantity: number, selections: Selections) => void;
  onRemove: (productId: string, variantId: string | null, selections: Selections) => void;
}

/**
 * The cart drawer's lines: a small picture, the name with "option · price"
 * under it, a − qty + stepper and a trash button. The − at quantity 1 also
 * removes the line, and + stops at the units in stock. A bundle lists what it contains.
 */
export function CartDrawerItems({ items, currency, onQuantityChange, onRemove }: CartDrawerItemsProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [bundleContents, setBundleContents] = useState<Map<string, BundleItem[]>>(new Map());

  const bundleIds = items
    .filter((i) => i.product?.product_type === "bundle")
    .map((i) => i.productId)
    .sort()
    .join(",");

  useEffect(() => {
    if (!bundleIds) {
      setBundleContents(new Map());
      return;
    }
    let cancelled = false;
    getBundleContentsMap(bundleIds.split(","))
      .then((m) => {
        if (!cancelled) setBundleContents(m);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bundleIds]);

  const money = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;

  return (
    <ul>
      {items.map((item) => {
        const selections = item.bundleSelections ?? null;
        const variantId = item.variantId ?? null;
        const option = [item.variant?.variant_name, item.variant?.color].filter(Boolean).join(" · ");
        const contains = (bundleContents.get(item.productId) ?? [])
          .filter((c) => !c.option_group_id || selections?.[c.option_group_id] === c.id)
          .map((c) => `${c.quantity_needed}× ${c.component?.name ?? ""}`)
          .join(", ");
        const atMax = item.quantity >= item.stock;
        const key = `${item.productId}-${variantId ?? "no-variant"}-${selections ? JSON.stringify(Object.entries(selections).sort()) : "none"}`;

        return (
          <li key={key} className="flex items-center gap-3 border-b border-dashed border-border py-3">
            <div className="relative h-14.5 w-14.5 shrink-0 overflow-hidden rounded-xl bg-primary/10">
              <ProductImage src={item.imageUrl} alt="" sizes="58px" />
            </div>
            <div className="min-w-0 flex-1 text-[14.5px] leading-snug">
              <p className="line-clamp-2">{item.product?.name ?? item.productName}</p>
              <small className="text-[13px] text-muted-foreground">
                {option && `${option} · `}
                {money(item.displayPrice)}
                {item.discountPercentage > 0 && <s className="ml-1 text-xs">{money(item.originalPrice)}</s>}
              </small>
              {contains && <small className="mt-0.5 block text-xs text-muted-foreground line-clamp-2">{contains}</small>}
              {item.isOutOfStock && <small className="block text-xs font-semibold text-destructive">{t.home.outOfStock}</small>}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <div className="inline-flex shrink-0 items-center overflow-hidden rounded-xl border-[1.5px] border-border bg-card">
                <button
                  type="button"
                  aria-label={item.quantity <= 1 ? t.cart.removeItem : "−"}
                  onClick={() =>
                    item.quantity <= 1
                      ? onRemove(item.productId, variantId, selections)
                      : onQuantityChange(item.productId, variantId, item.quantity - 1, selections)
                  }
                  className="h-10.5 w-10 text-lg active:bg-muted"
                >
                  −
                </button>
                <span className="min-w-7.5 text-center font-bold tabular-nums">{n(item.quantity)}</span>
                <button
                  type="button"
                  aria-label="+"
                  disabled={atMax || item.isOutOfStock}
                  onClick={() => onQuantityChange(item.productId, variantId, item.quantity + 1, selections)}
                  className="h-10.5 w-10 text-lg active:bg-muted disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                aria-label={t.cart.removeItem}
                onClick={() => onRemove(item.productId, variantId, selections)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

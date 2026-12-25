import { storeBase } from "@/lib/utils/storePath";
import { createElement, Fragment, type ReactNode } from "react";
import type { Product, ProductVariant } from "@/lib/types/product";
import { getEffectivePrice } from "@/lib/utils/getEffectivePrice";

/** Units available for a variant, or for a simple product (summed across its variants when it has them). */
export function stockOf(product: Product, variant?: ProductVariant | null): number {
  const one = (v: ProductVariant) => v.product_inventory?.[0]?.quantity_available ?? v.stock?.quantity_available ?? 0;
  if (variant) return one(variant);
  if (product.variants && product.variants.length > 0) {
    return product.variants.reduce((sum, v) => sum + Math.max(0, one(v)), 0);
  }
  return product.product_inventory?.[0]?.quantity_available ?? product.stock?.quantity_available ?? 0;
}

/**
 * Bundles have no inventory row of their own, so their stock is not known
 * here; the add-to-cart flow and checkout check it. Treat them as available.
 */
export function isAvailable(product: Product, variant?: ProductVariant | null): boolean {
  if (product.product_type === "bundle" && !variant) return true;
  return stockOf(product, variant) > 0;
}

export interface PriceInfo {
  price: number;
  original: number;
  discountPct: number;
  /** Bundle only: how much less than buying the parts separately. */
  bundleSavings: number;
}

/** Price shown right now for a product (or one of its variants), honouring flash-sale windows. */
export function priceOf(product: Product, variant?: ProductVariant | null): PriceInfo {
  const source = variant ?? product.variants?.[0] ?? product;
  const { price, originalPrice } = getEffectivePrice(source);
  const original = Math.max(originalPrice, price);
  const discountPct = original > price ? Math.round(((original - price) / original) * 100) : 0;
  const bundleSavings =
    product.product_type === "bundle" && (product.component_value ?? 0) > price
      ? (product.component_value ?? 0) - price
      : 0;
  return { price, original, discountPct, bundleSavings };
}

/** True when the shopper has to choose something on the product page (a bundle slot with alternatives). */
export function needsProductPage(product: Product): boolean {
  return product.product_type === "bundle" && product.bundle_has_options === true;
}

/** Replaces `{key}` placeholders in a translated string. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

/** Soonest sale end among the products, or null when none has one. */
export function earliestSaleEnd(products: Product[]): string | null {
  const now = Date.now();
  let best: string | null = null;
  for (const p of products) {
    const ends = p.sale_ends_at ?? p.variants?.find((v) => v.sale_ends_at)?.sale_ends_at ?? null;
    if (!ends || new Date(ends).getTime() <= now) continue;
    if (!best || new Date(ends) < new Date(best)) best = ends;
  }
  return best;
}

export function productHref(storeSlug: string, product: Product): string {
  return `${storeBase(storeSlug)}/product/${product.slug}`;
}

/** The product's main photo, or null when it has none. */
export function imageOf(product: Product): string | null {
  return product.images?.[0] ?? product.primary_image?.image_url ?? null;
}

/**
 * Like fill(), for values that are not plain text, such as the currency
 * symbol (which can be an icon).
 */
export function fillNode(template: string, values: Record<string, ReactNode>): ReactNode[] {
  return template
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((part, i) => {
      const key = /^\{(\w+)\}$/.exec(part)?.[1];
      return createElement(Fragment, { key: i }, key !== undefined ? values[key] : part);
    });
}

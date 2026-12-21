import type { Product, ProductVariant } from "@/lib/types/product";

/** Price shown on a home page card, for a product or one of its variants. */
export interface UnitPricing {
  price: number;
  originalPrice: number;
  hasDiscount: boolean;
  discountPct: number;
}

/**
 * The selling price and crossed-out price of a product, or of the chosen
 * variant when one is given. Same rule the existing home cards use: a variant
 * price wins over the product price, and a discounted price of 0 means "none".
 */
export function getUnitPricing(product: Product, variant?: ProductVariant | null): UnitPricing {
  const v = variant ?? product.variants?.[0];
  const originalPrice = v?.base_price ?? product.base_price;
  const price =
    v?.discounted_price && v.discounted_price > 0
      ? v.discounted_price
      : (v?.base_price ?? product.discounted_price ?? product.base_price);
  const hasDiscount = originalPrice > price;
  return {
    price,
    originalPrice,
    hasDiscount,
    discountPct: hasDiscount ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0,
  };
}

/** The picture a card shows: the first image, else the primary image, else none. */
export function getProductImageUrl(product: Product): string | null {
  return product.images?.[0] ?? product.primary_image?.image_url ?? null;
}

/**
 * Whether a shopper must choose something before buying (a variant, or a
 * bundle slot with alternatives). Those go to the product page rather than
 * being added with a guess.
 */
export function needsConfiguration(product: Product): boolean {
  return (
    (product.variants?.length ?? 0) > 0 ||
    (product.product_type === "bundle" && product.bundle_has_options === true)
  );
}

/** Units on the shelf for a product or one variant; null when no stock figure is available (e.g. bundles). */
export function getStockLeft(product: Product, variant?: ProductVariant | null): number | null {
  if (variant) {
    const inv = variant.product_inventory?.[0]?.quantity_available;
    return inv ?? variant.stock?.quantity_available ?? null;
  }
  const inv = product.product_inventory?.[0]?.quantity_available;
  return inv ?? product.stock?.quantity_available ?? null;
}

/** Units on the shelf across the product and all its variants; null when no stock figure is available (e.g. bundles). */
export function getTotalStockLeft(product: Product): number | null {
  const variants = product.variants ?? [];
  if (variants.length === 0) return getStockLeft(product);
  let total = 0;
  let known = false;
  for (const v of variants) {
    const left = getStockLeft(product, v);
    if (left !== null) {
      known = true;
      total += Math.max(0, left);
    }
  }
  return known ? total : null;
}

/** Whether one variant can be bought right now. */
export function isVariantInStock(variant: ProductVariant): boolean {
  const inv = variant.product_inventory?.[0];
  if (inv && inv.quantity_available > 0) return true;
  return (variant.stock?.quantity_available ?? 0) > 0;
}

/**
 * A product description as plain text. Owners write descriptions in a rich
 * editor, so the stored text holds tags like &lt;p&gt; and &lt;strong&gt;; this
 * is for showing a short preview as text, never for inserting as HTML.
 */
export function descriptionToText(html: string | undefined | null): string {
  if (!html) return "";
  return html
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Below this many units a card says "Only N left". */
export const LOW_STOCK_AT = 8;

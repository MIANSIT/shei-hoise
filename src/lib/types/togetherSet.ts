import type { HomeRingProduct } from "@/lib/types/homeRing";

/** Fewest and most products one Better together set holds. */
export const TOGETHER_MIN_PRODUCTS = 2;
export const TOGETHER_MAX_PRODUCTS = 6;
/** Most sets a store can have. */
export const TOGETHER_MAX_SETS = 4;

export type TogetherDiscountType = "percentage" | "fixed_amount";

/** A row of store_together_sets. */
export interface TogetherSet {
  id: string;
  store_id: string;
  name: string;
  product_ids: string[];
  discount_type: TogetherDiscountType;
  discount_value: number;
  /** How many of the set's products the shopper must take before the discount applies. */
  min_items: number;
  /** The auto-apply coupon that carries the discount; null if it was deleted by hand. */
  coupon_id: string | null;
  is_active: boolean;
  sort_order: number;
}

/** A set with its products, as the admin list shows it. */
export interface TogetherSetAdminRow extends TogetherSet {
  products: HomeRingProduct[];
}

/**
 * The discount a set gives for a basket: nothing until `items` reaches
 * `min_items`, then a percentage of `amount` or a fixed sum (never more than
 * `amount`). The same rule validateCoupon applies at checkout; this copy is
 * only for showing the price before the shopper adds anything.
 * @param set - the set's discount fields
 * @param amount - what the chosen products cost
 * @param items - how many units are chosen
 */
export function computeTogetherDiscount(
  set: Pick<TogetherSet, "discount_type" | "discount_value" | "min_items">,
  amount: number,
  items: number,
): number {
  if (items < set.min_items || amount <= 0) return 0;
  const raw = set.discount_type === "percentage" ? (amount * set.discount_value) / 100 : set.discount_value;
  return Math.round(Math.min(raw, amount) * 100) / 100;
}

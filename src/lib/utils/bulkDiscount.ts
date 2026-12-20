export type BulkDiscountMode = "percent" | "amount";

export interface DiscountedPrice {
  discounted_price: number;
  discount_amount: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The discount one product or variant gets, worked out from its own MRP
 * (selling price = MRP − discount, the same rule as the product form).
 * Returns null when there is no usable MRP or the price would drop to zero or below.
 */
export function discountFor(
  basePrice: number | null | undefined,
  mode: BulkDiscountMode,
  value: number,
): DiscountedPrice | null {
  const mrp = Number(basePrice ?? 0);
  if (!(mrp > 0) || !(value > 0)) return null;

  const amount = round2(mode === "percent" ? (mrp * value) / 100 : value);
  const price = round2(mrp - amount);
  return amount > 0 && price > 0 ? { discounted_price: price, discount_amount: amount } : null;
}

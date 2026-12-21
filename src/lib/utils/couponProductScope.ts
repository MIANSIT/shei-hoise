/** One cart line as the product-limited coupon check sees it. */
export interface ScopeLine {
  productId: string;
  /** Line total: unit price × quantity. */
  amount: number;
  /** Units on the line; a missing quantity counts as one. */
  quantity?: number;
}

export interface ProductScopeResult {
  /** What the matching lines cost in total. */
  amount: number;
  /** How many units the matching lines hold. */
  items: number;
}

/**
 * The part of a cart a product-limited coupon (a Better together set) counts:
 * the lines of its own products, their total, and how many units they add up
 * to. One rule for the checkout check (validateCoupon) and any preview, so
 * they never disagree.
 * @param lines - the cart's lines
 * @param productIds - the products the coupon is limited to
 */
export function applyProductScope(lines: readonly ScopeLine[], productIds: readonly string[]): ProductScopeResult {
  const allowed = new Set(productIds);
  let amount = 0;
  let items = 0;
  for (const line of lines) {
    if (!allowed.has(line.productId)) continue;
    amount += line.amount;
    items += line.quantity ?? 1;
  }
  return { amount, items };
}

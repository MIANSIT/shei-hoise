/**
 * Whether a coupon's category rules let a product through. One rule for the checkout
 * check (validateCoupon) and the shop's "price with coupon" preview, so they never disagree.
 *
 * - `allowed` empty: every product qualifies; otherwise the product must sit in at least one of them.
 * - `excluded`: a product in ANY of these never qualifies, even when it is also in an allowed category
 *   (a handmade collar tagged Accessories + Local gets nothing from an "Accessories, except Local" coupon).
 * @param allowed - Categories the coupon is limited to (empty or missing = all products)
 * @param excluded - Categories the coupon leaves out (empty or missing = none)
 * @param productCategoryIds - Every category the product is in
 * @returns true when the product can get the coupon
 */
export function couponCoversProduct(
  allowed: readonly string[] | null | undefined,
  excluded: readonly string[] | null | undefined,
  productCategoryIds: readonly string[] | null | undefined,
): boolean {
  const categories = productCategoryIds ?? [];
  if ((excluded ?? []).some((c) => categories.includes(c))) return false;
  if ((allowed ?? []).length === 0) return true;
  return (allowed ?? []).some((c) => categories.includes(c));
}

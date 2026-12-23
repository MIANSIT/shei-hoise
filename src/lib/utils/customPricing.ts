/**
 * Plan flag for plans without a list price (Enterprise): the shop contacts us and we agree a
 * price for that shop. Set in the admin panel with the "Price set per store" switch.
 * Such a plan has ৳0 in its price columns, so check this before treating a plan as free.
 */
export const CUSTOM_PRICING_FEATURE = "custom_pricing";

/** @returns true when the plan's price is agreed shop by shop, so it can't be started or renewed online */
export function isCustomPriced(plan: { features?: unknown } | null | undefined): boolean {
  const features = plan?.features;
  if (!features || typeof features !== "object" || Array.isArray(features)) return false;
  return (features as Record<string, unknown>)[CUSTOM_PRICING_FEATURE] === true;
}

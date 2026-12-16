import { BundleItemType } from "@/lib/schema/bundleSchema";

// Plain sync helper (not a Server Action), kept beside validateBundleOptionGroups.ts for the same reason.

const keyOf = (item: BundleItemType) => `${item.component_product_id}-${item.component_variant_id || "none"}`;

/**
 * The same product (and variant) added to a bundle more than once becomes one line with the quantities
 * added together, so "can + can + can" is saved as "can × 3". Lines inside a choice group are left alone:
 * they are alternatives, not extra copies.
 */
export function mergeBundleItems(items: BundleItemType[]): BundleItemType[] {
  const merged: BundleItemType[] = [];
  const seen = new Map<string, BundleItemType>();
  for (const item of items) {
    if (item.option_group_id) {
      merged.push(item);
      continue;
    }
    const existing = seen.get(keyOf(item));
    if (existing) {
      existing.quantity_needed += item.quantity_needed;
    } else {
      const copy = { ...item };
      seen.set(keyOf(item), copy);
      merged.push(copy);
    }
  }
  return merged;
}

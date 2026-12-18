import { groupBundleLines } from "@/lib/utils/bundleLines";

interface ShipmentItem {
  id?: string;
  parent_order_item_id?: string | null;
  product_name: string;
  quantity: number;
  variant_details?: { variant_name?: string | null } | null;
}

/** Couriers cap the item text (Paperfly's productBrief is 250); stay under it. */
const MAX_LENGTH = 250;

/**
 * The parcel's item text sent to the courier (Pathao, Paperfly, Steadfast):
 * "Cat Food 1.3kg (Chicken) x2, Shampoo x1", so the rider and the courier's
 * panel show what's inside and how many. Cut with "…" if it's too long.
 * @returns the description, or undefined when the order has no items
 */
export function buildShipmentItemDescription(items: ShipmentItem[] | null | undefined): string | undefined {
  if (!items?.length) return undefined;
  // A bundle reads as one entry with its contents, not as extra items of its own.
  const text = groupBundleLines(items)
    .map(({ item, parts }) => {
      const variant = item.variant_details?.variant_name ? ` (${item.variant_details.variant_name})` : "";
      const contents = parts.length ? ` [${parts.map((p) => `${p.product_name} x${p.quantity}`).join(", ")}]` : "";
      return `${item.product_name}${variant}${contents} x${item.quantity}`;
    })
    .join(", ");
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text;
}

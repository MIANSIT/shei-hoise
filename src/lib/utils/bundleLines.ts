// A bundle is saved as one priced line plus a zero-price line for each thing inside it (parent_order_item_id).
// These helpers keep the contents with their bundle wherever an order is shown.

interface BundleLine {
  id?: string;
  parent_order_item_id?: string | null;
  product_name: string;
  quantity: number;
}

/** Each top-level line with the items inside it (empty for a normal product). */
export function groupBundleLines<T extends BundleLine>(lines: readonly T[]): { item: T; parts: T[] }[] {
  const ids = new Set(lines.map((line) => line.id).filter(Boolean));
  // A part whose bundle line is not in the list stays a line of its own, so nothing is ever hidden.
  const isPart = (line: T) => !!line.parent_order_item_id && ids.has(line.parent_order_item_id);
  return lines
    .filter((line) => !isPart(line))
    .map((item) => ({ item, parts: item.id ? lines.filter((line) => line.parent_order_item_id === item.id) : [] }));
}

/** For invoices and receipts: one line per bundle, with each thing inside on its own short line under the name. */
export function withBundleContents<T extends BundleLine>(lines: readonly T[]): T[] {
  return groupBundleLines(lines).map(({ item, parts }) =>
    parts.length === 0
      ? item
      : { ...item, product_name: [item.product_name, ...parts.map((p) => `  • ${p.product_name} x${p.quantity}`)].join("\n") },
  );
}

/** A printed name from withBundleContents as HTML: the contents smaller and grey under the bundle's name. */
export function bundleNameHtml(name: string): string {
  const [first, ...contents] = name.split("\n");
  return first + contents.map((line) => `<div style="font-size:0.85em;color:#6b7280;padding-left:6px">${line.trim()}</div>`).join("");
}

/** What is physically in the parcel: a bundle's contents, not the bundle line that only carries the price. */
export function physicalLines<T extends BundleLine>(lines: readonly T[]): T[] {
  return groupBundleLines(lines).flatMap(({ item, parts }) => (parts.length > 0 ? parts : [item]));
}

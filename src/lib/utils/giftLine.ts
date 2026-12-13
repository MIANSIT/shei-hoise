/**
 * Gift lines: a product given free. The line sells at 0 and keeps the usual price in gift_unit_price,
 * which is also what marks it as a gift. One product can be on an order twice: paid and free.
 */

interface GiftMark {
  gift_unit_price?: number | null;
}

interface GiftableLine extends GiftMark {
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  invoice_unit_price?: number | null;
}

export function isGiftLine(line: GiftMark): boolean {
  return line.gift_unit_price != null;
}

/** What a gift line would have sold for, as printed: "৳250". */
export function giftWorth(line: GiftMark & { quantity: number }, currencyIcon: string): string {
  const value = giftValue([line]);
  return `${currencyIcon}${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

/** The name printed on invoices and receipts. */
export function giftName(name: string, line: GiftMark & { quantity: number }, currencyIcon: string): string {
  return isGiftLine(line) ? `${name} (Free gift, worth ${giftWorth(line, currencyIcon)})` : name;
}

/** Splits giftName()'s note off, for layouts that cut long names. `note` is "" for a paid line. */
export function splitGiftNote(name: string): { base: string; note: string } {
  const note = name.match(/ \(Free gift[^)]*\)$/)?.[0] ?? "";
  return { base: name.slice(0, name.length - note.length), note };
}

/** What the gifts on these lines would have sold for. */
export function giftValue(lines: readonly (GiftMark & { quantity: number })[]): number {
  return lines.reduce((sum, l) => sum + Number(l.gift_unit_price ?? 0) * Number(l.quantity), 0);
}

/** A gift always sells at 0, whatever the screen sent. */
export function asFreeLine<T extends GiftableLine>(line: T): T {
  return isGiftLine(line) ? { ...line, unit_price: 0, total_price: 0, invoice_unit_price: null } : line;
}

const sameProduct = (a: GiftableLine, b: { product_id: string; variant_id?: string | null }) =>
  a.product_id === b.product_id && (a.variant_id || null) === (b.variant_id || null);

/** Units of one product across all its lines, paid and free: what must fit in stock. */
export function unitsOfProduct(lines: readonly GiftableLine[], productId: string, variantId?: string | null): number {
  return lines
    .filter((l) => sameProduct(l, { product_id: productId, variant_id: variantId }))
    .reduce((sum, l) => sum + l.quantity, 0);
}

/** Replaces the line at `index` with `next`, folding `moved` into the product's other line of that kind if there is one. */
function moveUnits<T extends GiftableLine>(lines: readonly T[], index: number, left: T | null, moved: T): T[] {
  const into = lines.findIndex((l, i) => i !== index && sameProduct(l, moved) && isGiftLine(l) === isGiftLine(moved));
  const result: T[] = [];
  lines.forEach((line, i) => {
    if (i === index) {
      if (left) result.push(left);
      if (into === -1) result.push(moved);
    } else if (i === into) {
      const quantity = line.quantity + moved.quantity;
      result.push({ ...line, quantity, total_price: line.unit_price * quantity });
    } else {
      result.push(line);
    }
  });
  return result;
}

/** Makes `count` units of a paid line free. */
export function giftUnits<T extends GiftableLine>(lines: readonly T[], index: number, count: number): T[] {
  const line = lines[index];
  if (!line || isGiftLine(line) || count < 1) return [...lines];
  const free = Math.min(count, line.quantity);
  const paid = line.quantity - free;
  return moveUnits(
    lines,
    index,
    paid > 0 ? { ...line, quantity: paid, total_price: line.unit_price * paid } : null,
    { ...line, quantity: free, unit_price: 0, total_price: 0, invoice_unit_price: null, gift_unit_price: line.unit_price },
  );
}

/** Turns a gift line back into a paid one at its usual price. */
export function removeGift<T extends GiftableLine>(lines: readonly T[], index: number): T[] {
  const line = lines[index];
  if (!line || !isGiftLine(line)) return [...lines];
  const price = Number(line.gift_unit_price);
  return moveUnits(lines, index, null, { ...line, unit_price: price, total_price: price * line.quantity, gift_unit_price: null });
}

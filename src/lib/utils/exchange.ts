/**
 * Return / exchange maths and how an exchange order's lines print. An exchange is a new order whose returned items
 * are lines with a negative quantity — see the 20261221000000 migration.
 */

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

interface SoldLine {
  quantity: number;
  unit_price: number;
  invoice_unit_price?: number | null;
}

/**
 * What the customer really paid for one unit of a line: the printed price, less the line's share of the order's
 * discount. This is what a returned unit is worth.
 */
export function paidUnitPrice(line: SoldLine, orderLines: readonly SoldLine[], orderDiscount: number): number {
  const price = Number(line.invoice_unit_price ?? line.unit_price);
  const gross = orderLines.reduce(
    (sum, l) => sum + Number(l.invoice_unit_price ?? l.unit_price) * Math.max(0, Number(l.quantity)),
    0,
  );
  if (!(orderDiscount > 0) || !(gross > 0)) return roundMoney(price);
  return roundMoney(price * Math.max(0, 1 - orderDiscount / gross));
}

interface ExchangeLine {
  quantity: number;
  return_of_item_id?: string | null;
}

/** A line that only keeps a damaged item's cost as a loss. It is never printed. */
export function isWriteOffLine(line: ExchangeLine): boolean {
  return !!line.return_of_item_id && Number(line.quantity) > 0;
}

/** The lines an invoice or receipt prints. */
export function printableLines<T extends ExchangeLine>(lines: readonly T[]): T[] {
  return lines.filter((line) => !isWriteOffLine(line));
}

/** The printed name: returned items say so. */
export function returnedName(name: string, line: ExchangeLine): string {
  return Number(line.quantity) < 0 ? `Returned: ${name}` : name;
}

/** The label of an exchange order's total, printed beside the amount without its sign. */
export function exchangeTotalLabel(total: number): string {
  if (total > 0) return "Customer paid";
  if (total < 0) return "Returned to customer";
  return "Even exchange";
}

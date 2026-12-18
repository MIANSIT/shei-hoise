// Single source of truth for "how much does this vendor currently owe."
//
// The vendor owes for everything on their confirmed invoices, at the price each
// invoice was sent at (goods, less the invoice discount, plus delivery). From
// that comes off the goods they handed back, valued at the price recorded on
// the return, and every payment ever recorded (a refund is a negative payment).
//
//   due = invoiced − returned − paid
//
// This is exactly what the vendor statement adds up, and what the Accounts tab
// and the per-branch due already used, so every screen shows the same balance.
//
// It deliberately does NOT value the vendor's remaining stock at its last
// dispatch price. Stock is one pooled number per product, so a product sent at
// 175 and later at 180 would have all its older units re-priced at 180 and the
// due would drift away from the invoices (the old "Adjustment" on the statement).
export function calculateVendorCurrentDue(params: {
  /** Sum of confirmed invoice totals: goods − discount + delivery charge. */
  invoicedTotal: number;
  /** Goods handed back (unsold or after sale), at the price recorded on each return. */
  returnedValue: number;
  totalPaid: number;
}): number {
  return round2(params.invoicedTotal - params.returnedValue - params.totalPaid);
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

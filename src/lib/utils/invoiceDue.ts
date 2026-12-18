/**
 * The Paid / Due lines under an invoice's total. Same rule as the POS receipt:
 * an unpaid order shows both (Paid even when 0), a paid one shows neither.
 */
export function invoiceDue(totalDue: number, amountPaid = 0, paymentStatus = "pending") {
  const due = Math.max(0, totalDue - amountPaid);
  return { show: paymentStatus.toLowerCase() === "pending" && due > 0, paid: amountPaid, due };
}

/**
 * The optional "Previous due / Total outstanding" block under an invoice's
 * totals: the customer's other unpaid orders, plus this order's own due.
 * Hidden when there is no previous due (or the store has the option off).
 */
export function invoicePreviousDue(
  totalDue: number,
  amountPaid = 0,
  paymentStatus = "pending",
  previousDue = 0,
) {
  const previous = Math.max(0, previousDue);
  const thisOrder = invoiceDue(totalDue, amountPaid, paymentStatus);
  return {
    show: previous > 0,
    previous,
    outstanding: previous + (thisOrder.show ? thisOrder.due : 0),
  };
}

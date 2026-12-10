/**
 * The Paid / Due lines under an invoice's total. Same rule as the POS receipt:
 * an unpaid order shows both (Paid even when 0), a paid one shows neither.
 */
export function invoiceDue(totalDue: number, amountPaid = 0, paymentStatus = "pending") {
  const due = Math.max(0, totalDue - amountPaid);
  return { show: paymentStatus.toLowerCase() === "pending" && due > 0, paid: amountPaid, due };
}

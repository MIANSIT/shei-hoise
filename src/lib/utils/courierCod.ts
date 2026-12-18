/**
 * An order whose money belongs to a courier, not the customer: online Cash on Delivery, and any order
 * a COD settlement has paid (once settled, its payment method becomes the way the courier paid —
 * cash, mobile banking or bank — so the settlement id is what marks it as a courier order).
 * Such an order is never a customer due.
 */
export function isCourierCodOrder(order: {
  payment_method?: string | null;
  channel?: string | null;
  cod_settlement_id?: string | null;
}): boolean {
  if (order.cod_settlement_id) return true;
  return order.payment_method === "cod" && order.channel !== "pos";
}

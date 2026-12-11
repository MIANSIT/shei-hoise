import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Server-only (not a server action module). Which side of an exchange each order is on:
 *  - "exchange": the order is itself a return / exchange;
 *  - "original": items were returned from it.
 * Changing either one's status or items would count a return twice, so those edits are refused.
 * Empty before the 20261221000000 migration is applied.
 */
export async function getExchangeLocks(orderIds: string[]): Promise<Map<string, "exchange" | "original">> {
  const locks = new Map<string, "exchange" | "original">();
  if (orderIds.length === 0) return locks;

  const [originals, own] = await Promise.all([
    supabaseAdmin.from("orders").select("exchange_of_order_id").in("exchange_of_order_id", orderIds),
    supabaseAdmin.from("orders").select("id").in("id", orderIds).not("exchange_of_order_id", "is", null),
  ]);
  for (const row of (own.data ?? []) as { id: string }[]) locks.set(row.id, "exchange");
  // Set last: an exchange that was itself exchanged counts as "original", so it can't be deleted first.
  for (const row of (originals.data ?? []) as { exchange_of_order_id: string }[]) {
    locks.set(row.exchange_of_order_id, "original");
  }
  return locks;
}

export function exchangeLockMessage(lock: "exchange" | "original"): string {
  return lock === "exchange"
    ? "This is a return / exchange order, so it can't be changed. To undo it, delete it."
    : "Items from this order were returned or exchanged, so its status and items can't be changed. Delete the exchange order first.";
}

interface LockedOrder {
  status: string;
  payment_status: string;
  channel?: string | null;
}

/**
 * Why this status / payment change is refused on an exchange or its original, or null when it is allowed.
 * Marking a due or cash-on-delivery order paid is allowed on both. A courier exchange can also move forward to
 * delivered; cancelling it is done by deleting it, which puts the stock right.
 */
export function exchangeChangeError(
  lock: "exchange" | "original" | undefined,
  order: LockedOrder,
  toStatus?: string,
  toPaymentStatus?: string,
): string | null {
  if (!lock) return null;
  const statusChanged = !!toStatus && toStatus !== order.status;
  const paymentChanged = !!toPaymentStatus && toPaymentStatus !== order.payment_status;
  const settling = order.payment_status === "pending" && toPaymentStatus === "paid";
  const courier = lock === "exchange" && order.channel === "online";
  const statusOk = !statusChanged || (courier && toStatus !== "cancelled" && toStatus !== "returned");
  return statusOk && (!paymentChanged || settling) ? null : exchangeLockMessage(lock);
}

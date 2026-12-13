"use server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  BRANCH_SCOPE_ERROR,
  canUseBranch,
  checkDeleteWindow,
  getAuthorizedStoreId,
  logDeleted,
} from "@/lib/permissions/server";
import { OrderStatus } from "@/lib/types/enums";
import { moveOrderStock } from "./orderStock";
import { exchangeLockMessage, getExchangeLocks } from "./exchangeLock";
import { getOrderDue } from "./orderDue";
import { EXCHANGE_CREDIT_METHOD } from "@/lib/utils/exchange";

// Statuses whose stock still sits in quantity_reserved (order creation
// reserves it immediately, regardless of payment status — see
// orderService.ts). Deleting one of these orders outright used to be
// blocked in the UI specifically so the reservation wouldn't be orphaned
// forever with no order left to ever release it; releasing it here instead
// means the UI no longer has to force a cancel step first.
const RESERVED_STATUSES: string[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.SHIPPED,
];


async function releaseReservedStock(orderId: string): Promise<void> {
  const { data: items } = await supabaseAdmin
    .from("order_items")
    .select("product_id, variant_id, quantity")
    .eq("order_id", orderId);
  // Bundle header rows are skipped by order_stock_move (no stock of their own).
  await moveOrderStock(orderId, items ?? [], "release");
}

/**
 * Removes the ledger entries of an exchange being deleted. If it had taken money off the original order's due, that
 * due comes back. Returns an error message when the entries can't be removed.
 */
async function undoExchangePayments(
  storeId: string,
  order: { id: string; order_number: string; exchange_of_order_id?: string | null },
): Promise<string | null> {
  const originalId = order.exchange_of_order_id;
  let credited = false;
  if (originalId) {
    const { data, error } = await supabaseAdmin
      .from("customer_payments")
      .delete()
      .eq("store_id", storeId)
      .eq("order_id", originalId)
      .eq("payment_method", EXCHANGE_CREDIT_METHOD)
      .eq("notes", `Exchange #${order.order_number}`)
      .select("id");
    if (error) return `Could not reverse the due: ${error.message}`;
    credited = (data ?? []).length > 0;
  }

  // Money recorded against the exchange itself, including dues collected on it later.
  const { error } = await supabaseAdmin
    .from("customer_payments")
    .delete()
    .eq("store_id", storeId)
    .eq("order_id", order.id);
  if (error) return `Could not remove the exchange's payments: ${error.message}`;
  if (!credited || !originalId) return null;

  // The original was unpaid when the credit was given. Unless it has been fully paid since, it is due again.
  const { data: original } = await supabaseAdmin
    .from("orders")
    .update({ payment_status: "pending", updated_at: new Date().toISOString() })
    .eq("id", originalId)
    .eq("store_id", storeId)
    .select("customer_id")
    .single();
  if (original?.customer_id && (await getOrderDue(storeId, original.customer_id, originalId)) <= 0.01) {
    await supabaseAdmin.from("orders").update({ payment_status: "paid" }).eq("id", originalId);
  }
  return null;
}

export async function deleteOrder(
  orderId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const storeResult = await getAuthorizedStoreId("orders.delete");
    if (!storeResult.ok) {
      return { success: false, error: storeResult.error };
    }

    // Full row + items: copied into the activity log before they're gone.
    const { data: order, error: fetchError } = await supabaseAdmin
      .from("orders")
      .select("*, order_items (*)")
      .eq("id", orderId)
      .eq("store_id", storeResult.storeId)
      .single();

    if (fetchError || !order) return { success: false, error: "Order not found" };

    const tooOld = checkDeleteWindow(storeResult.actor, order.created_at);
    if (tooOld) return { success: false, error: tooOld };
    if (order.branch_id && !canUseBranch(storeResult.actor, order.branch_id)) {
      return { success: false, error: BRANCH_SCOPE_ERROR };
    }

    const lock = (await getExchangeLocks([orderId])).get(orderId);
    if (lock === "original") return { success: false, error: exchangeLockMessage(lock) };

    if (lock === "exchange") {
      const undone = await undoExchangePayments(storeResult.storeId, order);
      if (undone) return { success: false, error: undone };
      // Deleting an exchange undoes it: replacements return to the shelf (or stop being held, if not delivered
      // yet), and returned items that had been put back leave it again.
      const lines: { product_id: string; variant_id: string | null; quantity: number; return_of_item_id?: string | null }[] =
        order.order_items ?? [];
      await moveOrderStock(
        orderId,
        lines.filter((l) => !l.return_of_item_id),
        RESERVED_STATUSES.includes(order.status) ? "release" : "restock",
      );
      if (!order.return_restock_pending) {
        await moveOrderStock(orderId, lines.filter((l) => l.return_of_item_id), "restock");
      }
    } else if (RESERVED_STATUSES.includes(order.status)) {
      await releaseReservedStock(orderId);
    }

    const { error: itemsError } = await supabaseAdmin
      .from("order_items")
      .delete()
      .eq("order_id", orderId);
    if (itemsError) return { success: false, error: "Failed to delete order items" };

    const { error: deleteError } = await supabaseAdmin
      .from("orders")
      .delete()
      .eq("id", orderId)
      .eq("store_id", storeResult.storeId);
    if (deleteError) return { success: false, error: "Failed to delete order" };

    await logDeleted(
      storeResult.actor,
      "orders",
      "order",
      order,
      `Deleted order #${order.order_number} (${order.status}, ৳${order.total_amount})`,
    );

    return { success: true };
  } catch (error) {
    console.error("Error in deleteOrder:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "An unexpected error occurred",
    };
  }
}

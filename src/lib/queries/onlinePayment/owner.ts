"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { toPublicStorageUrl } from "@/lib/supabase/publicUrl";
import { requirePermission, logActivity } from "@/lib/permissions/server";
import { recordCustomerPayment } from "@/lib/queries/customers/recordCustomerPayment";
import { updateOrder } from "@/lib/queries/orders/updateOrder";
import { getOrderDue } from "@/lib/queries/orders/orderDue";
import { OrderStatus } from "@/lib/types/enums";
import type { ActionResult } from "@/lib/queries/staff/types";
import type { OnlineMethod, OnlinePaymentRow, OnlinePayStatus, ReviewAction } from "./types";

/** Orders still needing the shop's attention: to verify, waiting for payment, or TrxID not found. */
export async function getOpenOnlinePayments(): Promise<ActionResult<OnlinePaymentRow[]>> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok) return auth;

  const { data, error } = await supabaseAdmin
    .from("order_online_payments")
    .select("*, orders:order_id!inner (order_number, status, payment_status, shipping_address)")
    .eq("store_id", auth.actor.storeId)
    .in("status", ["waiting", "submitted", "not_found"])
    .neq("orders.status", "cancelled")
    .neq("orders.payment_status", "paid")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return { ok: false, error: "Could not load. Ask support to check the database update." };

  return {
    ok: true,
    data: (data ?? []).map((row) => ({
      orderId: row.order_id,
      orderNumber: row.orders.order_number,
      customerName: row.orders.shipping_address?.customer_name ?? "",
      customerPhone: row.orders.shipping_address?.phone ?? "",
      method: row.method as OnlineMethod,
      amount: Number(row.amount),
      status: row.status as OnlinePayStatus,
      trxId: row.trx_id,
      token: row.token,
      hasScreenshot: !!row.screenshot_path,
      createdAt: row.created_at,
    })),
  };
}

/** A link to the customer's screenshot that works for ten minutes. */
export async function getPaymentScreenshotUrl(orderId: string): Promise<ActionResult<string>> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok) return auth;
  const { data: row } = await supabaseAdmin
    .from("order_online_payments")
    .select("screenshot_path")
    .eq("order_id", orderId)
    .eq("store_id", auth.actor.storeId)
    .maybeSingle();
  if (!row?.screenshot_path) return { ok: false, error: "No screenshot." };
  const { data, error } = await supabaseAdmin.storage.from("payment-screenshots").createSignedUrl(row.screenshot_path, 600);
  if (error || !data) return { ok: false, error: "The screenshot could not be opened." };
  return { ok: true, data: toPublicStorageUrl(data.signedUrl) };
}

export async function reviewOnlinePayment(orderId: string, action: ReviewAction): Promise<ActionResult> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok) return auth;
  const storeId = auth.actor.storeId;

  const { data: row } = await supabaseAdmin
    .from("order_online_payments")
    .select("*, orders:order_id (order_number, customer_id, branch_id)")
    .eq("order_id", orderId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!row?.orders) return { ok: false, error: "Order not found." };

  const open = ["waiting", "submitted", "not_found"];
  const changed = { ok: false as const, error: "This order was already updated. Reload the page." };
  if (!open.includes(row.status)) return changed;

  // Claim the row first, so two clicks can never record the money twice.
  const next: Record<ReviewAction, OnlinePayStatus> = {
    received: "received",
    not_found: "not_found",
    cod: "switched_cod",
    cancel: "cancelled",
  };
  const { data: claimed, error } = await supabaseAdmin
    .from("order_online_payments")
    .update({ status: next[action], reviewed_at: new Date().toISOString() })
    .eq("order_id", orderId)
    .eq("status", row.status)
    .select("order_id");
  if (error) return { ok: false, error: error.code === "23505" ? "This TrxID is already used on another order." : error.message };
  if (!claimed?.length) return changed;

  const undo = () =>
    supabaseAdmin.from("order_online_payments").update({ status: row.status }).eq("order_id", orderId);

  if (action === "received") {
    const due = await getOrderDueSafe(storeId, row.orders.customer_id, orderId, Number(row.amount));
    const amount = Math.min(Number(row.amount), due);
    if (amount > 0) {
      const paid = await recordCustomerPayment({
        storeId,
        customerId: row.orders.customer_id,
        orderId,
        amount,
        paymentMethod: "mobile_banking",
        paymentDate: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }),
        notes: `${row.method === "bkash" ? "bKash" : "Bangla QR"}${row.trx_id ? ` TrxID ${row.trx_id}` : ""}`,
      });
      if (!paid.success) {
        await undo();
        return { ok: false, error: paid.error ?? "Could not record the payment." };
      }
    }
  } else if (action === "cod" || action === "cancel") {
    const result = await updateOrder(
      orderId,
      action === "cod" ? { payment_method: "cod" } : { status: OrderStatus.CANCELLED },
    );
    if (!result.success) {
      await undo();
      return { ok: false, error: result.error ?? "Could not update the order." };
    }
  }

  await logActivity(auth.actor, {
    action: "orders.online_payment",
    entityType: "order",
    entityId: orderId,
    summary: `Online payment on #${row.orders.order_number}: ${next[action].replace("_", " ")}`,
  });
  return { ok: true };
}

async function getOrderDueSafe(storeId: string, customerId: string, orderId: string, fallback: number): Promise<number> {
  // An order paid on delivery is the courier's money, so it has no "customer due" to read: use the advance asked for.
  const due = await getOrderDue(storeId, customerId, orderId);
  return due > 0 ? due : fallback;
}

export interface OrderOnlineState {
  status: OnlinePayStatus;
  /** Money already received online for this order, to take off what the courier collects. */
  received: number;
}

/** For courier booking: which of these orders were placed with online payment, and what has come in. */
export async function getOrderOnlineStates(orderIds: string[]): Promise<Record<string, OrderOnlineState>> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok || orderIds.length === 0) return {};
  const { data } = await supabaseAdmin
    .from("order_online_payments")
    .select("order_id, status, amount")
    .eq("store_id", auth.actor.storeId)
    .in("order_id", orderIds);
  return Object.fromEntries(
    (data ?? []).map((row) => [
      row.order_id,
      { status: row.status as OnlinePayStatus, received: row.status === "received" ? Number(row.amount) : 0 },
    ]),
  );
}

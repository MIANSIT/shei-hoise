"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthorizedStoreId, requireOwner, logActivity } from "@/lib/permissions/server";
import type { ActionResult } from "@/lib/queries/staff/types";
import { OrderStatus, PaymentStatus } from "@/lib/types/enums";
import { computeBranchOrderBalances, isLedgerSettledOrder } from "./customerDueMath";
import { isCourierCodOrder } from "@/lib/utils/courierCod";

/** Whether the store prints the customer's previous due on invoices (off when the column is not in the database yet). */
async function previousDueEnabled(storeId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from("stores")
      .select("invoice_show_previous_due")
      .eq("id", storeId)
      .maybeSingle();
    if (error || !data) return false;
    return data.invoice_show_previous_due === true;
  } catch {
    return false;
  }
}

/** Owner: the current "Show previous due on invoices" switch. */
export async function getInvoicePreviousDueSetting(): Promise<ActionResult<{ enabled: boolean }>> {
  const result = await requireOwner();
  if (!result.ok) return result;
  return { ok: true, data: { enabled: await previousDueEnabled(result.actor.storeId) } };
}

/** Owner: turns the "Show previous due on invoices" switch on or off. */
export async function saveInvoicePreviousDueSetting(enabled: boolean): Promise<ActionResult> {
  try {
    const result = await requireOwner();
    if (!result.ok) return result;

    const { error } = await supabaseAdmin
      .from("stores")
      .update({ invoice_show_previous_due: enabled === true })
      .eq("id", result.actor.storeId);
    if (error) {
      return {
        ok: false,
        error: "Could not save. If this keeps happening, ask support to check the database update.",
      };
    }

    await logActivity(result.actor, {
      action: "store.invoice_previous_due_updated",
      summary: enabled ? "Turned on previous due on invoices" : "Turned off previous due on invoices",
    });
    return { ok: true };
  } catch (err) {
    console.error("saveInvoicePreviousDueSetting failed:", err);
    return { ok: false, error: "Could not save. Please try again." };
  }
}

type Rows = { data: unknown[] | null; error: unknown };

type OrderRow = {
  id: string;
  customer_id: string | null;
  branch_id?: string | null;
  payment_method: string | null;
  channel: string | null;
  cod_settlement_id?: string | null;
};

type CustomerOrderRow = {
  id: string;
  created_at: string;
  total_amount: number;
  payment_status: string;
  payment_method: string | null;
  channel: string | null;
  cod_settlement_id?: string | null;
  paid_at?: string | null;
  updated_at?: string | null;
  branch_id?: string | null;
};

type PaymentRow = { amount: number; order_id: string | null; created_at: string; branch_id?: string | null };

/**
 * For the invoices of these orders: how much the customer still owes on their OTHER orders,
 * keyed by order id. Same figure as the Customer Dues page (courier COD orders are left out:
 * that cash is the courier's to hand over). Empty when the store has the option off; an order
 * with no saved customer, no previous due, or a courier COD order of its own has no entry.
 * Never throws: on any problem the invoice simply prints without the block.
 */
export async function getInvoicePreviousDues(orderIds: string[]): Promise<Record<string, number>> {
  try {
    const auth = await getAuthorizedStoreId("orders.view");
    if (!auth.ok || orderIds.length === 0) return {};
    const storeId = auth.storeId;
    if (!(await previousDueEnabled(storeId))) return {};

    const ids = [...new Set(orderIds)].slice(0, 500);
    const orderCols = "id, customer_id, payment_method, channel, cod_settlement_id";
    let ordersRes: Rows = await supabaseAdmin
      .from("orders")
      .select(`${orderCols}, branch_id`)
      .eq("store_id", storeId)
      .in("id", ids);
    if (ordersRes.error) {
      ordersRes = await supabaseAdmin.from("orders").select(orderCols).eq("store_id", storeId).in("id", ids);
    }
    const orders = ((ordersRes.data ?? []) as unknown as OrderRow[]).filter((o) => o.customer_id);
    if (orders.length === 0) return {};

    const customerIds = [...new Set(orders.map((o) => o.customer_id as string))];
    const custCols =
      "id, customer_id, created_at, updated_at, total_amount, payment_status, payment_method, channel, cod_settlement_id, paid_at";
    let custOrdersRes: Rows = await supabaseAdmin
      .from("orders")
      .select(`${custCols}, branch_id`)
      .eq("store_id", storeId)
      .in("customer_id", customerIds)
      .neq("payment_status", PaymentStatus.REFUNDED)
      .neq("status", OrderStatus.CANCELLED)
      .neq("status", OrderStatus.RETURNED)
      .order("created_at", { ascending: true });
    if (custOrdersRes.error) {
      custOrdersRes = await supabaseAdmin
        .from("orders")
        .select(custCols)
        .eq("store_id", storeId)
        .in("customer_id", customerIds)
        .neq("payment_status", PaymentStatus.REFUNDED)
        .neq("status", OrderStatus.CANCELLED)
        .neq("status", OrderStatus.RETURNED)
        .order("created_at", { ascending: true });
    }
    let paymentsRes: Rows = await supabaseAdmin
      .from("customer_payments")
      .select("amount, order_id, customer_id, created_at, branch_id")
      .eq("store_id", storeId)
      .in("customer_id", customerIds);
    if (paymentsRes.error) {
      paymentsRes = await supabaseAdmin
        .from("customer_payments")
        .select("amount, order_id, customer_id, created_at")
        .eq("store_id", storeId)
        .in("customer_id", customerIds);
    }
    if (custOrdersRes.error || paymentsRes.error) return {};

    const custOrders = (custOrdersRes.data ?? []) as unknown as (CustomerOrderRow & { customer_id: string })[];
    const payments = (paymentsRes.data ?? []) as unknown as (PaymentRow & { customer_id: string })[];

    // Per customer: the due left on each unpaid order (same waterfall as Customer Dues).
    const dueByCustomer = new Map<string, { orderId: string; branchId: string | null; due: number }[]>();
    for (const customerId of customerIds) {
      const mine = custOrders.filter((o) => o.customer_id === customerId);
      const myPayments = payments.filter((p) => p.customer_id === customerId);
      const paymentTimes = myPayments.map((p) => p.created_at);
      const ledger = mine
        .filter((o) => o.payment_status !== PaymentStatus.PAID || isLedgerSettledOrder(o, paymentTimes))
        .filter((o) => !isCourierCodOrder(o));
      const balances = computeBranchOrderBalances(
        ledger.map((o) => ({ id: o.id, total_amount: Number(o.total_amount), branch_id: o.branch_id ?? null })),
        myPayments,
      );
      const byId = new Map(balances.map((b) => [b.order_id, b]));
      dueByCustomer.set(
        customerId,
        ledger
          .filter((o) => o.payment_status !== PaymentStatus.PAID)
          .map((o) => ({
            orderId: o.id,
            branchId: o.branch_id ?? null,
            due: byId.get(o.id)?.due_remaining ?? 0,
          })),
      );
    }

    const result: Record<string, number> = {};
    for (const order of orders) {
      // An online COD order's own cash is the courier's: no previous-due block on it.
      if (isCourierCodOrder(order)) continue;
      const previous = (dueByCustomer.get(order.customer_id as string) ?? [])
        .filter((d) => d.orderId !== order.id && (d.branchId ?? null) === (order.branch_id ?? null))
        .reduce((sum, d) => sum + d.due, 0);
      if (previous > 0.005) result[order.id] = Math.round(previous * 100) / 100;
    }
    return result;
  } catch (err) {
    console.error("getInvoicePreviousDues failed:", err);
    return {};
  }
}

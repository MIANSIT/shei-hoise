import { supabaseAdmin } from "@/lib/supabase/admin";
import { computeBranchOrderBalances, isLedgerSettledOrder } from "@/lib/queries/customers/customerDueMath";
import { roundMoney } from "@/lib/utils/exchange";
import { isCourierCodOrder } from "@/lib/utils/courierCod";

interface DueOrderRow {
  id: string;
  total_amount: number;
  branch_id?: string | null;
  payment_status: string;
  payment_method: string | null;
  channel?: string | null;
  cod_settlement_id?: string | null;
  status: string;
  paid_at?: string | null;
  created_at: string;
  updated_at?: string | null;
}

interface DuePaymentRow {
  amount: number;
  order_id: string | null;
  branch_id?: string | null;
  created_at: string;
}

/**
 * Server-only (not a server action module). What the customer still owes on one unpaid order — the same rules as
 * the Customer Dues page (getCustomersWithDue).
 */
export async function getOrderDue(storeId: string, customerId: string, orderId: string): Promise<number> {
  const [ordersRes, paymentsRes] = await Promise.all([
    supabaseAdmin
      .from("orders")
      .select("*")
      .eq("store_id", storeId)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: true }),
    supabaseAdmin.from("customer_payments").select("*").eq("store_id", storeId).eq("customer_id", customerId),
  ]);
  if (ordersRes.error) throw new Error(ordersRes.error.message);
  if (paymentsRes.error) throw new Error(paymentsRes.error.message);

  const payments = (paymentsRes.data ?? []) as DuePaymentRow[];
  const paymentTimes = payments.map((p) => p.created_at);
  const orders = ((ordersRes.data ?? []) as DueOrderRow[]).filter(
    (o) =>
      o.payment_status !== "refunded" &&
      o.status !== "cancelled" &&
      o.status !== "returned" &&
      // Online COD is the courier's to hand over, not a customer due.
      !isCourierCodOrder(o) &&
      (o.payment_status !== "paid" || isLedgerSettledOrder(o, paymentTimes)),
  );
  const balance = computeBranchOrderBalances(
    orders.map((o) => ({ id: o.id, total_amount: Number(o.total_amount), branch_id: o.branch_id ?? null })),
    payments,
  ).find((b) => b.order_id === orderId);
  return roundMoney(Math.max(0, balance?.due_remaining ?? 0));
}

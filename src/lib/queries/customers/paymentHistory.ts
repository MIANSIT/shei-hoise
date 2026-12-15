"use server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  authorizeForStore,
  authorizeForStoreAny,
  BRANCH_SCOPE_ERROR,
  canUseBranch,
  logActivity,
} from "@/lib/permissions/server";
import { EXCHANGE_CREDIT_METHOD, roundMoney } from "@/lib/utils/exchange";
import { SPLIT_METHODS } from "@/lib/utils/paymentSplit";
import { computeBranchOrderBalances, isLedgerSettledOrder } from "./customerDueMath";
import { isCourierCodOrder } from "@/lib/utils/courierCod";

/** One collection is saved as a row per invoice, a moment apart. */
const SAME_COLLECTION_MS = 15_000;
const VIEW_PERMISSIONS = ["customers.view", "customers.collect_payment", "customers.edit_payment"];

export interface PaymentEntry {
  /** The ledger rows behind this one collection. */
  ids: string[];
  amount: number;
  method: string;
  date: string;
  createdAt: string;
  notes: string;
  /** Staff name; empty for the owner. */
  by: string;
  /** Made by an exchange or a refund, so it is only undone from there. */
  locked: boolean;
  invoices: { orderNumber: string | null; amount: number }[];
}

export interface PaymentHistory {
  entries: PaymentEntry[];
  due: number;
  collected: number;
}

export interface DeletePreview {
  dueBefore: number;
  dueAfter: number;
  /** Paid invoices that become unpaid again. */
  reopened: { orderNumber: string; due: number }[];
}

type Failure = { error: string };

interface OrderRow {
  id: string;
  order_number: string;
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

interface PaymentRow {
  id: string;
  order_id: string | null;
  amount: number;
  branch_id?: string | null;
  payment_method: string | null;
  payment_date: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

function isLocked(p: PaymentRow): boolean {
  return Number(p.amount) < 0 || p.payment_method === EXCHANGE_CREDIT_METHOD || !!p.notes?.startsWith("Exchange #");
}

async function loadLedger(storeId: string, customerId: string) {
  const [orders, payments] = await Promise.all([
    supabaseAdmin
      .from("orders")
      .select("*")
      .eq("store_id", storeId)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .from("customer_payments")
      .select("*")
      .eq("store_id", storeId)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: true }),
  ]);
  if (orders.error) throw new Error(orders.error.message);
  if (payments.error) throw new Error(payments.error.message);
  return { orders: (orders.data ?? []) as OrderRow[], payments: (payments.data ?? []) as PaymentRow[] };
}

/**
 * What the customer owes now, and what removing these ledger rows would change, with the same rules as the
 * Customer Dues page.
 */
function planRemoval(orders: OrderRow[], payments: PaymentRow[], removeIds: readonly string[]) {
  const removing = new Set(removeIds);
  const pinned = new Set(payments.filter((p) => removing.has(p.id)).map((p) => p.order_id));
  const times = payments.map((p) => p.created_at);
  const inLedger = orders.filter(
    (o) =>
      o.payment_status !== "refunded" &&
      o.status !== "cancelled" &&
      o.status !== "returned" &&
      // Online COD is the courier's to hand over, not a customer due.
      !isCourierCodOrder(o) &&
      (o.payment_status !== "paid" || isLedgerSettledOrder(o, times) || pinned.has(o.id)),
  );
  const rows = inLedger.map((o) => ({ id: o.id, total_amount: Number(o.total_amount), branch_id: o.branch_id ?? null }));
  const dueMap = (list: PaymentRow[]) =>
    new Map(computeBranchOrderBalances(rows, list).map((b) => [b.order_id, b.due_remaining]));
  const before = dueMap(payments);
  const after = dueMap(payments.filter((p) => !removing.has(p.id)));

  // Only invoices these rows were actually covering.
  const reopened = inLedger.filter(
    (o) => o.payment_status === "paid" && (before.get(o.id) ?? 0) <= 0.01 && (after.get(o.id) ?? 0) > 0.01,
  );
  const sum = (list: OrderRow[], dues: Map<string, number>) =>
    roundMoney(list.reduce((total, o) => total + Math.max(0, dues.get(o.id) ?? 0), 0));
  const unpaid = inLedger.filter((o) => o.payment_status !== "paid");
  return {
    dueBefore: sum(unpaid, before),
    dueAfter: sum([...unpaid, ...reopened], after),
    reopened,
    afterDue: after,
  };
}

export async function getPaymentHistory(
  storeId: string,
  customerId: string,
): Promise<{ data: PaymentHistory } | Failure> {
  try {
    const auth = await authorizeForStoreAny(storeId, VIEW_PERMISSIONS);
    if (!auth.ok) return { error: auth.error };
    const ledger = await loadLedger(storeId, customerId);
    const visible = (branchId?: string | null) => !branchId || canUseBranch(auth.actor, branchId);
    const orders = ledger.orders.filter((o) => visible(o.branch_id));
    const payments = ledger.payments.filter((p) => visible(p.branch_id));

    const staffIds = [...new Set(payments.map((p) => p.created_by).filter((id): id is string => !!id))];
    const { data: staff } = staffIds.length
      ? await supabaseAdmin
          .from("store_staff")
          .select("user_id, display_name")
          .eq("store_id", storeId)
          .in("user_id", staffIds)
      : { data: [] };
    const names = new Map((staff ?? []).map((s) => [s.user_id as string, s.display_name as string]));
    const numbers = new Map(ledger.orders.map((o) => [o.id, o.order_number]));

    const groups: { entry: PaymentEntry; last: PaymentRow }[] = [];
    for (const p of payments) {
      const locked = isLocked(p);
      const invoice = { orderNumber: p.order_id ? (numbers.get(p.order_id) ?? null) : null, amount: Number(p.amount) };
      const group = groups[groups.length - 1];
      const joins =
        group &&
        group.entry.locked === locked &&
        group.last.payment_method === p.payment_method &&
        group.last.payment_date === p.payment_date &&
        group.last.notes === p.notes &&
        group.last.created_by === p.created_by &&
        Date.parse(p.created_at) - Date.parse(group.last.created_at) <= SAME_COLLECTION_MS;
      if (joins) {
        group.entry.ids.push(p.id);
        group.entry.amount = roundMoney(group.entry.amount + invoice.amount);
        group.entry.invoices.push(invoice);
        group.last = p;
        continue;
      }
      groups.push({
        last: p,
        entry: {
          ids: [p.id],
          amount: invoice.amount,
          method: p.payment_method ?? "",
          date: p.payment_date.slice(0, 10),
          createdAt: p.created_at,
          notes: p.notes ?? "",
          by: p.created_by ? (names.get(p.created_by) ?? "") : "",
          locked,
          invoices: [invoice],
        },
      });
    }

    return {
      data: {
        entries: groups
          .map((g) => g.entry)
          .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
        due: planRemoval(orders, payments, []).dueBefore,
        // Money that actually moved: a due credit from an exchange is not money.
        collected: roundMoney(
          payments
            .filter((p) => p.payment_method !== EXCHANGE_CREDIT_METHOD)
            .reduce((total, p) => total + Number(p.amount), 0),
        ),
      },
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not load the payments" };
  }
}

/** The rows being changed, checked: this customer's, editable, and in a branch the actor can use. */
async function loadEditable(storeId: string, customerId: string, ids: readonly string[]) {
  const auth = await authorizeForStore(storeId, "customers.edit_payment");
  if (!auth.ok) throw new Error(auth.error);
  const { orders, payments } = await loadLedger(storeId, customerId);
  const rows = payments.filter((p) => ids.includes(p.id));
  if (ids.length === 0 || rows.length !== ids.length) {
    throw new Error("This payment has changed. Close the history and open it again.");
  }
  if (rows.some(isLocked)) throw new Error("A payment made by an exchange or refund can't be changed here.");
  if (rows.some((p) => p.branch_id && !canUseBranch(auth.actor, p.branch_id))) throw new Error(BRANCH_SCOPE_ERROR);
  return { actor: auth.actor, orders, payments, rows };
}

export async function updateCustomerPayments(input: {
  storeId: string;
  customerId: string;
  ids: string[];
  method: string;
  date: string;
  notes: string;
}): Promise<{ success: true } | Failure> {
  try {
    const { actor, rows } = await loadEditable(input.storeId, input.customerId, input.ids);
    if (!SPLIT_METHODS.includes(input.method) && input.method !== rows[0].payment_method) {
      return { error: "Choose cash, mobile banking or bank." };
    }
    // Bangladesh date (UTC+6), like the money pages.
    const today = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date > today) {
      return { error: "Choose a payment date that is not in the future." };
    }
    const notes = input.notes.trim();
    if (notes.startsWith("Exchange #")) return { error: 'A note can\'t start with "Exchange #".' };

    const { error } = await supabaseAdmin
      .from("customer_payments")
      .update({ payment_method: input.method, payment_date: input.date, notes: notes || null })
      .eq("store_id", input.storeId)
      .in("id", input.ids);
    if (error) return { error: error.message };

    const total = roundMoney(rows.reduce((sum, p) => sum + Number(p.amount), 0));
    await logActivity(actor, {
      action: "customers.edit_payment",
      entityType: "customer",
      entityId: input.customerId,
      summary: `Edited due payment ৳${total}: ${rows[0].payment_method} ${rows[0].payment_date} → ${input.method} ${input.date}`,
      details: { before: rows },
    });
    return { success: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save the payment" };
  }
}

export async function previewDeletePayments(
  storeId: string,
  customerId: string,
  ids: string[],
): Promise<{ data: DeletePreview } | Failure> {
  try {
    const { orders, payments } = await loadEditable(storeId, customerId, ids);
    const plan = planRemoval(orders, payments, ids);
    return {
      data: {
        dueBefore: plan.dueBefore,
        dueAfter: plan.dueAfter,
        reopened: plan.reopened.map((o) => ({
          orderNumber: o.order_number,
          due: roundMoney(plan.afterDue.get(o.id) ?? 0),
        })),
      },
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not check the payment" };
  }
}

export async function deleteCustomerPayments(
  storeId: string,
  customerId: string,
  ids: string[],
): Promise<{ success: true } | Failure> {
  try {
    const { actor, orders, payments, rows } = await loadEditable(storeId, customerId, ids);
    const { reopened } = planRemoval(orders, payments, ids);

    const { error } = await supabaseAdmin.from("customer_payments").delete().eq("store_id", storeId).in("id", ids);
    if (error) return { error: error.message };

    // Written directly: the order screens refuse paid → unpaid on exchange orders, but here the money is gone.
    if (reopened.length > 0) {
      const { error: reopenError } = await supabaseAdmin
        .from("orders")
        .update({ payment_status: "pending", updated_at: new Date().toISOString() })
        .eq("store_id", storeId)
        .in("id", reopened.map((o) => o.id));
      if (reopenError) {
        return { error: `Payment deleted, but an invoice is still marked Paid: ${reopenError.message}` };
      }
    }

    const total = roundMoney(rows.reduce((sum, p) => sum + Number(p.amount), 0));
    await logActivity(actor, {
      action: "customers.edit_payment",
      entityType: "customer",
      entityId: customerId,
      summary: `Deleted due payment ৳${total} (${rows[0].payment_method}, ${rows[0].payment_date})`,
      details: { deleted_records: rows, reopened_orders: reopened.map((o) => o.order_number) },
    });
    return { success: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not delete the payment" };
  }
}

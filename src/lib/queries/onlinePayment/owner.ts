"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { toPublicStorageUrl } from "@/lib/supabase/publicUrl";
import { requirePermission, logActivity } from "@/lib/permissions/server";
import { onlineMoneyMethod, onlinePaymentAllowed, readSettings, toCheckoutOptions } from "./core";
import { recordCustomerPayment } from "@/lib/queries/customers/recordCustomerPayment";
import { updateOrder } from "@/lib/queries/orders/updateOrder";
import { getOrderDue } from "@/lib/queries/orders/orderDue";
import { OrderStatus } from "@/lib/types/enums";
import { fetchAllPaged } from "@/lib/queries/utils/fetchAllPaged";
import type { ActionResult } from "@/lib/queries/staff/types";
import type { OnlineMethod, OnlinePaymentRow, OnlinePayStatus, PayPart, ReviewAction } from "./types";

type PaymentJoin = {
  order_id: string;
  method: string;
  part: string;
  amount: number | string;
  status: string;
  trx_id: string | null;
  token: string;
  screenshot_path: string | null;
  screenshot_amount?: number | string | null;
  created_at: string;
  reviewed_at: string | null;
  orders: { order_number: string; shipping_address: { customer_name?: string; phone?: string } | null };
};

/** The saved part, with anything unexpected read as the whole amount. */
function toPart(value: unknown): PayPart {
  return value === "delivery" || value === "advance" ? value : "full";
}

function toRow(row: PaymentJoin): OnlinePaymentRow {
  return {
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
    screenshotAmount: row.screenshot_amount == null ? null : Number(row.screenshot_amount),
    createdAt: row.created_at,
    part: toPart(row.part),
    reviewedAt: row.reviewed_at,
  };
}

export type PaymentBucket = "verify" | "waiting" | "history";
export type HistoryFilter = "all" | "received" | "switched_cod" | "cancelled";

export interface PaymentPageQuery {
  bucket: PaymentBucket;
  filter?: HistoryFilter;
  search?: string;
  offset: number;
  limit?: number;
}

export interface PaymentPage {
  rows: OnlinePaymentRow[];
  /** Every payment matching the query, not just this page. */
  total: number;
}

interface BucketTotal {
  count: number;
  amount: number;
}

export interface PaymentSummary {
  verify: BucketTotal;
  waiting: BucketTotal;
  /** Received in the last 30 days. */
  received: BucketTotal;
}

const MAX_PAGE = 50;
const RECENT_DAYS = 30;

const FULL_SELECT = "*, orders:order_id!inner (order_number, status, payment_status, shipping_address)";
const KEY_SELECT = "order_id, created_at, reviewed_at, orders:order_id!inner (status, payment_status)";

type KeyRow = { order_id: string; created_at: string; reviewed_at: string | null };

/** Where a search looks: the TrxID, and the order's number, customer phone and customer name. */
const SEARCH_FIELDS = [
  "trx_id",
  "orders.order_number",
  "orders.shipping_address->>phone",
  "orders.shipping_address->>customer_name",
] as const;

/** One page of payments for a tab, newest first, with the full count. The shop can walk through all of them. */
export async function getOnlinePaymentPage(input: PaymentPageQuery): Promise<ActionResult<PaymentPage>> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok) return auth;
  const storeId = auth.actor.storeId;

  const limit = Math.min(Math.max(input.limit ?? 20, 1), MAX_PAGE);
  const offset = Math.max(input.offset, 0);
  const { bucket } = input;
  const filter = input.filter ?? "all";

  // The shop's payments in this tab, in the order the tab shows them.
  const scoped = (select: string, count?: "exact") => {
    let query = supabaseAdmin.from("order_online_payments").select(select, count ? { count } : undefined).eq("store_id", storeId);
    if (bucket === "history") {
      query = filter === "all" ? query.in("status", ["received", "cancelled", "switched_cod"]) : query.eq("status", filter);
      return query.order("reviewed_at", { ascending: false, nullsFirst: false }).order("order_id");
    }
    query = bucket === "verify" ? query.eq("status", "submitted") : query.in("status", ["waiting", "not_found"]);
    return query.neq("orders.status", "cancelled").neq("orders.payment_status", "paid").order("created_at", { ascending: false }).order("order_id");
  };
  const failed = { ok: false as const, error: "Could not load. Ask support to check the database update." };

  const term = (input.search ?? "").trim().replace(/[%\\*]/g, "");
  if (!term) {
    const { data, error, count } = await scoped(FULL_SELECT, "exact").range(offset, offset + limit - 1);
    if (error) return failed;
    return { ok: true, data: { rows: ((data ?? []) as unknown as PaymentJoin[]).map(toRow), total: count ?? 0 } };
  }

  // Search: the database cannot match a TrxID and a customer's phone in one OR, so each is searched on its own.
  // Only order ids and dates are read here (walked in pages, so there is no cap), then merged and cut to this page.
  let found: KeyRow[][];
  try {
    found = await Promise.all(
      SEARCH_FIELDS.map((field) =>
        fetchAllPaged<KeyRow>((from, to) => scoped(KEY_SELECT).ilike(field, `%${term}%`).range(from, to) as unknown as PromiseLike<{ data: KeyRow[] | null; error: { message: string } | null }>),
      ),
    );
  } catch {
    return failed;
  }

  const merged = new Map<string, KeyRow>();
  found.flat().forEach((row) => merged.set(row.order_id, row));
  const sortKey = (r: KeyRow) => (bucket === "history" ? (r.reviewed_at ?? "") : r.created_at);
  const ordered = [...merged.values()].sort((a, b) => sortKey(b).localeCompare(sortKey(a)) || a.order_id.localeCompare(b.order_id));
  const pageIds = ordered.slice(offset, offset + limit).map((r) => r.order_id);
  if (pageIds.length === 0) return { ok: true, data: { rows: [], total: ordered.length } };

  const { data, error } = await supabaseAdmin.from("order_online_payments").select(FULL_SELECT).eq("store_id", storeId).in("order_id", pageIds);
  if (error) return failed;
  const byId = new Map(((data ?? []) as unknown as PaymentJoin[]).map((row) => [row.order_id, row]));
  const rows = pageIds.flatMap((id) => (byId.has(id) ? [toRow(byId.get(id) as PaymentJoin)] : []));
  return { ok: true, data: { rows, total: ordered.length } };
}

/** The numbers on the three tiles. Reads only status and amount, so it stays light however many payments there are. */
export async function getOnlinePaymentSummary(): Promise<ActionResult<PaymentSummary>> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok) return auth;
  const storeId = auth.actor.storeId;
  const since = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000).toISOString();

  try {
    const [open, received] = await Promise.all([
      fetchAllPaged<{ status: string; amount: number | string }>((from, to) =>
        supabaseAdmin
          .from("order_online_payments")
          .select("status, amount, orders:order_id!inner (status, payment_status)")
          .eq("store_id", storeId)
          .in("status", ["waiting", "submitted", "not_found"])
          .neq("orders.status", "cancelled")
          .neq("orders.payment_status", "paid")
          .order("created_at", { ascending: false })
          .range(from, to),
      ),
      fetchAllPaged<{ amount: number | string }>((from, to) =>
        supabaseAdmin
          .from("order_online_payments")
          .select("amount")
          .eq("store_id", storeId)
          .eq("status", "received")
          .gte("reviewed_at", since)
          .order("created_at", { ascending: false })
          .range(from, to),
      ),
    ]);

    const total = (rows: { amount: number | string }[]): BucketTotal => ({
      count: rows.length,
      amount: rows.reduce((sum, r) => sum + Number(r.amount), 0),
    });
    return {
      ok: true,
      data: {
        verify: total(open.filter((r) => r.status === "submitted")),
        waiting: total(open.filter((r) => r.status !== "submitted")),
        received: total(received),
      },
    };
  } catch {
    return { ok: false, error: "Could not load. Ask support to check the database update." };
  }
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
    .select("*, orders:order_id (order_number, customer_id, branch_id, payment_method)")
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
        paymentMethod: onlineMoneyMethod(row.method === "bangla_qr" ? "bangla_qr" : "bkash", (await readSettings(storeId)).qrSettlesTo),
        paymentDate: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }),
        // The order number is kept in the note, so the payment can still be traced if the order is deleted later.
        notes: `#${row.orders.order_number} · ${row.method === "bkash" ? "bKash" : "Bangla QR"}${row.trx_id ? ` TrxID ${row.trx_id}` : ""}`,
      });
      if (!paid.success) {
        await undo();
        return { ok: false, error: paid.error ?? "Could not record the payment." };
      }
      // A cash on delivery order that is now fully paid online is no longer cash on delivery.
      if (row.part === "full" && row.orders.payment_method === "cod" && amount >= due - 0.01) {
        const method = onlineMoneyMethod(row.method === "bangla_qr" ? "bangla_qr" : "bkash", (await readSettings(storeId)).qrSettlesTo);
        await updateOrder(orderId, { payment_method: method }).catch(() => {});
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

/**
 * Lets the shop ask for payment online on an order that already exists (for example a cash on delivery order
 * where the shop now wants the delivery charge in advance). Creates the same private pay link a checkout order
 * gets. It never changes the order itself: the order changes only when the shop presses Received.
 */
export async function createOrderPaymentLink(
  orderId: string,
  requestedPart: PayPart,
  customAmount?: number,
): Promise<ActionResult<{ token: string; amount: number; part: PayPart }>> {
  const auth = await requirePermission("orders.edit");
  if (!auth.ok) return auth;
  const storeId = auth.actor.storeId;

  if (!(await onlinePaymentAllowed(storeId))) return { ok: false, error: "Online payment is not part of your plan." };
  const options = toCheckoutOptions(await readSettings(storeId));
  if (!options.bkash && !options.qr) return { ok: false, error: "Turn on bKash or Bangla QR in Payment setup first." };

  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, order_number, status, payment_status, total_amount, shipping_fee")
    .eq("id", orderId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!order) return { ok: false, error: "Order not found." };
  if (order.status === "cancelled" || order.status === "returned") return { ok: false, error: "This order is cancelled." };
  if (order.payment_status === "paid") return { ok: false, error: "This order is already paid." };

  const { data: existing } = await supabaseAdmin
    .from("order_online_payments")
    .select("token, status, part, amount")
    .eq("order_id", orderId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (existing && ["waiting", "submitted", "not_found"].includes(existing.status)) {
    // A link is already out: hand back the same one, so the customer never has two different links.
    return { ok: true, data: { token: existing.token, amount: Number(existing.amount), part: toPart(existing.part) } };
  }
  if (existing?.status === "received") return { ok: false, error: "Online payment was already received for this order." };

  const { data: payments } = await supabaseAdmin.from("customer_payments").select("amount").eq("order_id", orderId).eq("store_id", storeId);
  const paidSoFar = (payments ?? []).reduce((sum, p) => sum + Number(p.amount), 0);
  const stillDue = Math.round((Number(order.total_amount) - paidSoFar) * 100) / 100;
  if (stillDue <= 0.01) return { ok: false, error: "Nothing is due on this order." };

  let part: PayPart = requestedPart;
  let amount: number;
  if (part === "delivery") {
    amount = Math.round(Number(order.shipping_fee) * 100) / 100;
    if (amount <= 0.01) return { ok: false, error: "This order has no delivery charge to ask for." };
  } else if (part === "advance") {
    amount = Math.round(Number(customAmount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0.01) return { ok: false, error: "Type an amount to ask for." };
    // Asking for everything that is due is simply the full amount.
    if (amount >= stillDue - 0.01) part = "full";
  } else {
    amount = stillDue;
  }
  if (part === "full") amount = stillDue;
  if (amount > stillDue + 0.01) return { ok: false, error: "That is more than what is still due on this order." };

  const method: OnlineMethod = options.bkash ? "bkash" : "bangla_qr";
  const now = new Date().toISOString();
  const query = existing
    ? // A link that was cancelled or moved to cash on delivery starts again with the same private code.
      supabaseAdmin
        .from("order_online_payments")
        .update({ method, part, amount, status: "waiting", trx_id: null, screenshot_path: null, screenshot_amount: null, submitted_at: null, reviewed_at: null, created_at: now })
        .eq("order_id", orderId)
        .eq("store_id", storeId)
    : supabaseAdmin.from("order_online_payments").insert({ order_id: orderId, store_id: storeId, method, part, amount });
  const { data: saved, error } = await query.select("token").single();
  if (error || !saved) return { ok: false, error: "Could not create the payment link." };

  await logActivity(auth.actor, {
    action: "orders.online_payment",
    entityType: "order",
    entityId: orderId,
    summary: `Asked for ৳${amount} online (${part === "delivery" ? "delivery charge" : part === "advance" ? "advance" : "full amount"}) on #${order.order_number}`,
  });
  return { ok: true, data: { token: saved.token, amount, part } };
}

async function getOrderDueSafe(storeId: string, customerId: string, orderId: string, fallback: number): Promise<number> {
  // An order paid on delivery is the courier's money, so it has no "customer due" to read: use the advance asked for.
  const due = await getOrderDue(storeId, customerId, orderId);
  return due > 0 ? due : fallback;
}

export interface OrderOnlineState {
  status: OnlinePayStatus;
  /** The private pay link's code, so the shop can copy or send the link again. */
  token: string;
  /** Money already received online for this order, to take off what the courier collects. */
  received: number;
  /** Whether the shopper pays the whole order online or only the delivery charge. */
  part: PayPart;
  method: OnlineMethod;
  /** What the shopper was asked to pay online. */
  amount: number;
  /** What the shopper sent, so it can be read on the order itself. */
  trxId: string | null;
  submittedAt: string | null;
  hasScreenshot: boolean;
  screenshotAmount: number | null;
}

/** For courier booking: which of these orders were placed with online payment, and what has come in. */
export async function getOrderOnlineStates(orderIds: string[]): Promise<Record<string, OrderOnlineState>> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok || orderIds.length === 0) return {};
  const { data } = await supabaseAdmin
    .from("order_online_payments")
    .select("*")
    .eq("store_id", auth.actor.storeId)
    .in("order_id", orderIds);
  return Object.fromEntries(
    (data ?? []).map((row) => [
      row.order_id,
      { status: row.status as OnlinePayStatus, token: row.token as string, received: row.status === "received" ? Number(row.amount) : 0, part: toPart(row.part),
        method: row.method === "bangla_qr" ? "bangla_qr" : "bkash",
        amount: Number(row.amount),
        trxId: row.trx_id ?? null,
        submittedAt: row.submitted_at ?? null,
        hasScreenshot: !!row.screenshot_path,
        screenshotAmount: row.screenshot_amount == null ? null : Number(row.screenshot_amount),
      },
    ]),
  );
}

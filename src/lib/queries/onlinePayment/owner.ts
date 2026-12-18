"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { toPublicStorageUrl } from "@/lib/supabase/publicUrl";
import { requirePermission, logActivity } from "@/lib/permissions/server";
import { onlineMoneyMethod, readSettings } from "./core";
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
  created_at: string;
  reviewed_at: string | null;
  orders: { order_number: string; shipping_address: { customer_name?: string; phone?: string } | null };
};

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
    createdAt: row.created_at,
    part: row.part === "delivery" ? "delivery" : "full",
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
        paymentMethod: onlineMoneyMethod(row.method === "bangla_qr" ? "bangla_qr" : "bkash", (await readSettings(storeId)).qrSettlesTo),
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
  /** Whether the shopper pays the whole order online or only the delivery charge. */
  part: PayPart;
}

/** For courier booking: which of these orders were placed with online payment, and what has come in. */
export async function getOrderOnlineStates(orderIds: string[]): Promise<Record<string, OrderOnlineState>> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok || orderIds.length === 0) return {};
  const { data } = await supabaseAdmin
    .from("order_online_payments")
    .select("order_id, status, amount, part")
    .eq("store_id", auth.actor.storeId)
    .in("order_id", orderIds);
  return Object.fromEntries(
    (data ?? []).map((row) => [
      row.order_id,
      { status: row.status as OnlinePayStatus, received: row.status === "received" ? Number(row.amount) : 0, part: row.part === "delivery" ? "delivery" : "full" },
    ]),
  );
}

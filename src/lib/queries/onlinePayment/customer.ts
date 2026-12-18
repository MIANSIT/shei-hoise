"use server";

import { randomUUID } from "crypto";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { optimizeImage } from "@/lib/utils/optimizeImage";
import { rateLimit } from "@/lib/utils/rateLimit";
import { readSettings, toCheckoutOptions } from "./core";
import type { OnlineMethod, OnlinePayStatus, PayPageData, PayPart } from "./types";

/**
 * Actions for the shopper's payment page. No login: the unguessable token in the page link is the key, and nothing
 * about the customer is returned.
 */

const SHOT_BUCKET = "payment-screenshots";
const MAX_BYTES = 8 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PayResult = { ok: true } | { ok: false; error: "expired" | "trx" | "duplicate" | "image" | "failed" };

async function findPayment(token: string) {
  if (!UUID.test(token)) return null;
  const { data } = await supabaseAdmin
    .from("order_online_payments")
    .select("*, orders:order_id (order_number, total_amount, status, payment_status, payment_method)")
    .eq("token", token)
    .maybeSingle();
  if (!data?.orders) return null;
  return data;
}

/** The order's own state wins over the payment row: it may have been cancelled or paid from another screen. */
function liveStatus(row: { status: string }, order: { status: string; payment_status: string }): OnlinePayStatus {
  if (order.status === "cancelled" || order.status === "returned") return "cancelled";
  if (order.payment_status === "paid") return "received";
  return row.status as OnlinePayStatus;
}

export interface OpenPayment {
  token: string;
  orderNumber: string;
  amount: number;
}

/**
 * Which of these pay-page codes still wait for payment (up to ten, newest first), with what each needs.
 * `done` lists the codes that no longer do (paid, cancelled or unknown), so the browser can forget them.
 */
export async function getOpenPayments(tokens: string[]): Promise<{ open: OpenPayment[]; done: string[] }> {
  const wanted = [...new Set(tokens.filter((token) => UUID.test(token)))].slice(0, 10);
  if (wanted.length === 0) return { open: [], done: [] };
  const { data } = await supabaseAdmin
    .from("order_online_payments")
    .select("token, amount, status, created_at, orders:order_id (order_number, status, payment_status)")
    .in("token", wanted);
  type Row = { token: string; amount: number | string; status: string; created_at: string; orders: { order_number: string; status: string; payment_status: string } | null };
  const rows = (data ?? []) as unknown as Row[];
  const open = rows
    .filter((row) => row.orders && ["waiting", "not_found"].includes(liveStatus(row, row.orders)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((row) => ({ token: row.token, orderNumber: row.orders?.order_number ?? "", amount: Number(row.amount) }));
  const openTokens = new Set(open.map((item) => item.token));
  return { open, done: wanted.filter((token) => !openTokens.has(token)) };
}

export async function getPayPage(token: string): Promise<PayPageData | null> {
  const row = await findPayment(token);
  if (!row) return null;
  return {
    orderNumber: row.orders.order_number,
    total: Number(row.orders.total_amount),
    amount: Number(row.amount),
    part: row.part as PayPart,
    method: row.method as OnlineMethod,
    status: liveStatus(row, row.orders),
    trxId: row.trx_id,
    options: toCheckoutOptions(await readSettings(row.store_id)),
  };
}

async function allowed(token: string): Promise<boolean> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return rateLimit(`pay:${ip}:${token}`, 15, 10 * 60 * 1000).ok;
}

/** Saves the TrxID (and screenshot, if any). Form fields: "trxId", "method", "file". */
export async function submitPaymentProof(token: string, formData: FormData): Promise<PayResult> {
  if (!(await allowed(token))) return { ok: false, error: "failed" };
  const row = await findPayment(token);
  if (!row) return { ok: false, error: "expired" };
  const status = liveStatus(row, row.orders);
  if (status !== "waiting" && status !== "not_found" && status !== "submitted") return { ok: false, error: "expired" };

  const trxId = String(formData.get("trxId") ?? "").replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z0-9]{6,30}$/.test(trxId)) return { ok: false, error: "trx" };
  const method = formData.get("method") === "bangla_qr" ? "bangla_qr" : "bkash";

  let screenshotPath: string | null = row.screenshot_path;
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (!file.type.startsWith("image/") || file.size > MAX_BYTES) return { ok: false, error: "image" };
    try {
      const path = `${row.store_id}/${randomUUID()}.webp`;
      const bytes = await optimizeImage(await file.arrayBuffer());
      const { error } = await supabaseAdmin.storage.from(SHOT_BUCKET).upload(path, bytes, { contentType: "image/webp" });
      // The TrxID is what the owner checks, so a failed picture upload does not block the payment.
      if (!error) screenshotPath = path;
    } catch (err) {
      console.error("Payment screenshot could not be saved:", err);
    }
  }

  // What the shopper's browser read from the screenshot. It is only a hint for the shop, so it is not trusted for anything.
  const shown = Number(formData.get("shotAmount"));
  const shotAmount = Number.isFinite(shown) && shown > 0 && shown < 10_000_000 ? Math.round(shown * 100) / 100 : null;

  const base = { trx_id: trxId, method, screenshot_path: screenshotPath, status: "submitted", submitted_at: new Date().toISOString() };
  const save = (fields: Record<string, unknown>) =>
    supabaseAdmin
      .from("order_online_payments")
      .update(fields)
      .eq("order_id", row.order_id)
      .in("status", ["waiting", "not_found", "submitted"]);
  let { error } = await save({ ...base, screenshot_amount: shotAmount });
  // Before the database update adding that column is run, the payment must still go through without it.
  if (error && (error.code === "42703" || error.code === "PGRST204")) ({ error } = await save(base));
  if (error) return { ok: false, error: error.code === "23505" ? "duplicate" : "failed" };
  return { ok: true };
}

/** The shopper gives up on paying online and will pay the whole order on delivery. */
export async function switchToCashOnDelivery(token: string): Promise<PayResult> {
  if (!(await allowed(token))) return { ok: false, error: "failed" };
  const row = await findPayment(token);
  if (!row) return { ok: false, error: "expired" };
  const status = liveStatus(row, row.orders);
  if (status !== "waiting" && status !== "not_found") return { ok: false, error: "expired" };
  if (!toCheckoutOptions(await readSettings(row.store_id)).codEnabled) return { ok: false, error: "expired" };

  const { error } = await supabaseAdmin.from("orders").update({ payment_method: "cod" }).eq("id", row.order_id);
  if (error) return { ok: false, error: "failed" };
  await supabaseAdmin.from("order_online_payments").update({ status: "switched_cod" }).eq("order_id", row.order_id);
  return { ok: true };
}

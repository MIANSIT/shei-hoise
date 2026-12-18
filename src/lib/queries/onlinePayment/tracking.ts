"use server";

import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/utils/rateLimit";
import { checkoutOptionsFor } from "./core";

/** "Pay now" on the order tracking page. */

export interface UnpaidOrder {
  orderNumber: string;
  amount: number;
  token: string;
}

const OPEN = ["waiting", "not_found"];
const lastDigits = (phone: string) => phone.replace(/\D/g, "").slice(-10);

async function storeIdFor(storeSlug: string): Promise<string | null> {
  const { data } = await supabaseAdmin.from("stores").select("id").eq("store_slug", storeSlug).maybeSingle();
  return data?.id ?? null;
}

export interface TrackingPayments {
  show: boolean;
  /** The shopper's own orders still to pay. */
  orders: UnpaidOrder[];
  /** Order numbers whose TrxID was sent and is waiting for the shop to check. */
  checking: string[];
}

/** Whether this shop takes online payment, and the signed-in shopper's own unpaid orders. */
export async function getTrackingPayments(storeSlug: string): Promise<TrackingPayments> {
  const storeId = await storeIdFor(storeSlug);
  if (!storeId) return { show: false, orders: [], checking: [] };
  const options = await checkoutOptionsFor(storeId);
  const show = !!(options.bkash || options.qr);

  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (!user) return { show, orders: [], checking: [] };

  const { data: customers } = await supabaseAdmin
    .from("store_customers")
    .select("id")
    .eq("auth_user_id", user.id);
  const customerIds = (customers ?? []).map((c) => c.id);
  if (customerIds.length === 0) return { show, orders: [], checking: [] };

  const { data } = await supabaseAdmin
    .from("order_online_payments")
    .select("token, amount, status, orders:order_id!inner (order_number, status, payment_status, customer_id)")
    .eq("store_id", storeId)
    .in("status", [...OPEN, "submitted"])
    .in("orders.customer_id", customerIds)
    .neq("orders.status", "cancelled")
    .neq("orders.payment_status", "paid")
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as unknown as { token: string; amount: number; status: string; orders: { order_number: string } }[];
  return {
    show,
    orders: rows
      .filter((r) => r.status !== "submitted")
      .map((r) => ({ orderNumber: r.orders.order_number, amount: Number(r.amount), token: r.token })),
    checking: rows.filter((r) => r.status === "submitted").map((r) => r.orders.order_number),
  };
}

/**
 * A guest's way back to the payment page. Needs both the order number and the phone on that order, so knowing
 * someone's phone number alone opens nothing.
 */
export async function findPaymentToken(storeSlug: string, orderNumber: string, phone: string): Promise<string | null> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  if (!rateLimit(`pay-find:${ip}`, 10, 10 * 60 * 1000).ok) return null;

  const storeId = await storeIdFor(storeSlug);
  if (!storeId || lastDigits(phone).length < 10) return null;

  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status, payment_status, shipping_address")
    .eq("store_id", storeId)
    .eq("order_number", orderNumber.trim().replace(/^#/, "").toUpperCase())
    .maybeSingle();
  if (!order || order.status === "cancelled" || order.payment_status === "paid") return null;
  if (lastDigits(order.shipping_address?.phone ?? "") !== lastDigits(phone)) return null;

  const { data: payment } = await supabaseAdmin
    .from("order_online_payments")
    .select("token")
    .eq("order_id", order.id)
    .in("status", OPEN)
    .maybeSingle();
  return payment?.token ?? null;
}

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getStoreFeatureSubscription } from "@/lib/utils/getStoreFeatureSubscription";
import { hasFeature } from "@/lib/utils/planFeatures";
import { PaymentMethod } from "@/lib/types/enums";
import type { CheckoutPaymentOptions, OnlineMethod, OnlinePaymentSettings, QrSettlesTo } from "./types";

/** Server-only helpers (not a server action module). */

export const EMPTY_SETTINGS: OnlinePaymentSettings = {
  bkashEnabled: false,
  bkashNumber: "",
  bkashType: "merchant",
  qrEnabled: false,
  qrUrl: "",
  qrName: "",
  allowDeliveryOnly: true,
  codEnabled: true,
  qrSettlesTo: "mobile_banking",
};

/** The register method for money that came in by this online method. bKash is always mobile banking. */
export function onlineMoneyMethod(method: OnlineMethod, qrSettlesTo: QrSettlesTo | undefined): PaymentMethod {
  return method === "bangla_qr" && qrSettlesTo === "bank" ? PaymentMethod.BANK_TRANSFER : PaymentMethod.MOBILE_BANKING;
}

/** The shop's saved payment details; the defaults when nothing is saved or the table is not there yet. */
export async function readSettings(storeId: string): Promise<OnlinePaymentSettings> {
  const { data, error } = await supabaseAdmin
    .from("store_online_payment")
    .select("*")
    .eq("store_id", storeId)
    .maybeSingle();
  if (error || !data) return EMPTY_SETTINGS;
  return {
    bkashEnabled: data.bkash_enabled === true,
    bkashNumber: data.bkash_number ?? "",
    bkashType: data.bkash_type === "personal" ? "personal" : "merchant",
    qrEnabled: data.qr_enabled === true,
    qrUrl: data.qr_url ?? "",
    qrName: data.qr_name ?? "",
    allowDeliveryOnly: data.allow_delivery_only !== false,
    codEnabled: data.cod_enabled !== false,
    qrSettlesTo: data.qr_settles_to === "bank" ? "bank" : "mobile_banking",
  };
}

/** Only methods that are switched on and complete are offered. */
export function toCheckoutOptions(s: OnlinePaymentSettings): CheckoutPaymentOptions {
  const bkash = s.bkashEnabled && s.bkashNumber ? { number: s.bkashNumber, type: s.bkashType } : null;
  const qr = s.qrEnabled && s.qrUrl ? { url: s.qrUrl, name: s.qrName } : null;
  // With no working online method, cash on delivery stays on: a shop must always be able to sell.
  return { bkash, qr, allowDeliveryOnly: s.allowDeliveryOnly, codEnabled: s.codEnabled || (!bkash && !qr), qrSettlesTo: s.qrSettlesTo };
}

/** Online payment is a plan feature (subscription_plans.features). */
export async function onlinePaymentAllowed(storeId: string): Promise<boolean> {
  return hasFeature(await getStoreFeatureSubscription(storeId), "online_payment");
}

/** What a new order may be paid with: nothing extra unless the shop's plan includes online payment. */
export async function checkoutOptionsFor(storeId: string): Promise<CheckoutPaymentOptions> {
  if (!(await onlinePaymentAllowed(storeId))) return { bkash: null, qr: null, allowDeliveryOnly: false, codEnabled: true };
  return toCheckoutOptions(await readSettings(storeId));
}

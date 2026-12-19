"use server";

import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { toPublicStorageUrl } from "@/lib/supabase/publicUrl";
import { optimizeImage } from "@/lib/utils/optimizeImage";
import { requireOwner, logActivity } from "@/lib/permissions/server";
import type { ActionResult } from "@/lib/queries/staff/types";
import { checkoutOptionsFor, onlinePaymentAllowed, readSettings } from "./core";
import type { CheckoutPaymentOptions, OnlinePaymentSettings } from "./types";

const QR_BUCKET = "payment-qr";
const MAX_BYTES = 8 * 1024 * 1024;
const NOT_IN_PLAN = "Online payment is not part of your plan.";

/** What the checkout may offer. Public: these details are shown to every shopper anyway. */
export async function getCheckoutPaymentOptions(storeSlug: string): Promise<CheckoutPaymentOptions> {
  const { data: store } = await supabaseAdmin.from("stores").select("id").eq("store_slug", storeSlug).maybeSingle();
  if (!store) return { bkash: null, qr: null, allowDeliveryOnly: false, codEnabled: true };
  return checkoutOptionsFor(store.id);
}

export async function getOnlinePaymentSettings(): Promise<ActionResult<OnlinePaymentSettings>> {
  const result = await requireOwner();
  if (!result.ok) return result;
  return { ok: true, data: await readSettings(result.actor.storeId) };
}

export async function saveOnlinePaymentSettings(input: OnlinePaymentSettings): Promise<ActionResult> {
  const result = await requireOwner();
  if (!result.ok) return result;
  if (!(await onlinePaymentAllowed(result.actor.storeId))) return { ok: false, error: NOT_IN_PLAN };

  const number = input.bkashNumber.replace(/[\s-]/g, "");
  if (input.bkashEnabled && !/^(?:\+?88)?01\d{9}$/.test(number)) {
    return { ok: false, error: "Enter a valid bKash number, for example 01XXXXXXXXX." };
  }
  if (input.qrEnabled && !input.qrUrl) return { ok: false, error: "Upload your Bangla QR picture first." };

  if (!input.codEnabled && !input.bkashEnabled && !input.qrEnabled) {
    return { ok: false, error: "Turn on bKash or Bangla QR before turning off cash on delivery." };
  }

  // The picture that is saved now, so its file can be removed if this save replaces or removes it.
  const { data: before } = await supabaseAdmin.from("store_online_payment").select("qr_url").eq("store_id", result.actor.storeId).maybeSingle();

  const { error } = await supabaseAdmin.from("store_online_payment").upsert({
    store_id: result.actor.storeId,
    bkash_enabled: input.bkashEnabled === true,
    bkash_number: number || null,
    bkash_type: input.bkashType === "personal" ? "personal" : "merchant",
    qr_enabled: input.qrEnabled === true,
    qr_url: input.qrUrl || null,
    qr_name: input.qrName.trim().slice(0, 80) || null,
    allow_delivery_only: input.allowDeliveryOnly === true,
    cod_enabled: input.codEnabled !== false,
    qr_settles_to: input.qrSettlesTo === "bank" ? "bank" : "mobile_banking",
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: "Could not save. Ask support to check the database update." };

  await removeOldQrFile(result.actor.storeId, before?.qr_url ?? null, input.qrUrl || null);

  await logActivity(result.actor, { action: "store.online_payment_updated", summary: "Updated online payment settings" });
  return { ok: true };
}

/** Deletes the shop's previous QR picture file when a save replaced or removed it. Never touches another shop's files. */
async function removeOldQrFile(storeId: string, oldUrl: string | null, newUrl: string | null): Promise<void> {
  if (!oldUrl || oldUrl === newUrl) return;
  const marker = `/${QR_BUCKET}/`;
  const at = oldUrl.indexOf(marker);
  if (at < 0) return;
  const path = decodeURIComponent(oldUrl.slice(at + marker.length).split("?")[0]);
  // Only files inside this shop's own folder.
  if (!path.startsWith(`${storeId}/`) || path.includes("..")) return;
  try {
    await supabaseAdmin.storage.from(QR_BUCKET).remove([path]);
  } catch {
    // A leftover file is harmless; the save itself already worked.
  }
}

/** Saves the QR picture (form field "file") and returns its public link. */
export async function uploadPaymentQr(formData: FormData): Promise<ActionResult<string>> {
  const result = await requireOwner();
  if (!result.ok) return result;
  if (!(await onlinePaymentAllowed(result.actor.storeId))) return { ok: false, error: NOT_IN_PLAN };

  const file = formData.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/")) return { ok: false, error: "Choose an image file." };
  if (file.size > MAX_BYTES) return { ok: false, error: "That picture is too large. Use one under 8 MB." };

  try {
    const bytes = await optimizeImage(await file.arrayBuffer());
    const path = `${result.actor.storeId}/${randomUUID()}.webp`;
    const { error } = await supabaseAdmin.storage.from(QR_BUCKET).upload(path, bytes, { contentType: "image/webp" });
    if (error) return { ok: false, error: error.message };
    const { data } = supabaseAdmin.storage.from(QR_BUCKET).getPublicUrl(path);
    return { ok: true, data: toPublicStorageUrl(data.publicUrl) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not upload the picture." };
  }
}

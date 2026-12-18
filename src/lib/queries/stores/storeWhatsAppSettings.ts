"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireOwner, logActivity } from "@/lib/permissions/server";
import type { ActionResult } from "@/lib/queries/staff/types";

export interface WhatsAppSettings {
  number: string;
  enabled: boolean;
}

/** The owner's current WhatsApp chat settings; defaults when the columns do not exist yet. */
export async function getWhatsAppSettings(): Promise<ActionResult<WhatsAppSettings>> {
  const result = await requireOwner();
  if (!result.ok) return result;

  const { data, error } = await supabaseAdmin
    .from("stores")
    .select("whatsapp_number, whatsapp_chat_enabled")
    .eq("id", result.actor.storeId)
    .maybeSingle();

  if (error || !data) return { ok: true, data: { number: "", enabled: true } };
  return {
    ok: true,
    data: { number: data.whatsapp_number ?? "", enabled: data.whatsapp_chat_enabled !== false },
  };
}

/** Saves the dedicated WhatsApp number (empty = use the contact phone) and the on/off switch. */
export async function saveWhatsAppSettings(input: WhatsAppSettings): Promise<ActionResult> {
  try {
    const result = await requireOwner();
    if (!result.ok) return result;

    const number = typeof input.number === "string" ? input.number.trim() : "";
    const digits = number.replace(/\D/g, "");
    if (number && (digits.length < 10 || digits.length > 15 || number.length > 20)) {
      return { ok: false, error: "Enter a valid WhatsApp number, for example 01XXXXXXXXX." };
    }

    const { data: updated, error } = await supabaseAdmin
      .from("stores")
      .update({
        whatsapp_number: number || null,
        whatsapp_chat_enabled: input.enabled === true,
      })
      .eq("id", result.actor.storeId)
      .select("store_slug")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error: "Could not save. If this keeps happening, ask support to check the database update.",
      };
    }

    // Store pages are cached for a few minutes; drop that copy so the change shows at once.
    if (updated?.store_slug) revalidatePath(`/${updated.store_slug}`, "layout");

    await logActivity(result.actor, {
      action: "store.whatsapp_updated",
      summary: input.enabled ? "Updated WhatsApp chat settings" : "Turned off WhatsApp chat",
    });
    return { ok: true };
  } catch (err) {
    console.error("saveWhatsAppSettings failed:", err);
    return { ok: false, error: "Could not save. Please try again." };
  }
}

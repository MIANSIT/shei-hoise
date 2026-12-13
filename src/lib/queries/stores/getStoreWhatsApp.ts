import { supabaseAdmin } from "@/lib/supabase/admin";

export interface StoreWhatsApp {
  /** The number customers are sent to; null when chat is off or the store has no number at all. */
  phone: string | null;
}

/**
 * Resolves which number the storefront WhatsApp button and banner use:
 * the dedicated WhatsApp number, else the store's contact phone. Chat can be
 * switched off by the owner. Never throws: if the two WhatsApp columns are not
 * in the database yet, it behaves as before (contact phone, chat on).
 */
export async function getStoreWhatsApp(
  storeId: string,
  contactPhone: string | null,
): Promise<StoreWhatsApp> {
  try {
    const { data, error } = await supabaseAdmin
      .from("stores")
      .select("whatsapp_number, whatsapp_chat_enabled")
      .eq("id", storeId)
      .maybeSingle();

    if (error || !data) return { phone: contactPhone?.trim() || null };
    if (data.whatsapp_chat_enabled === false) return { phone: null };
    return { phone: data.whatsapp_number?.trim() || contactPhone?.trim() || null };
  } catch {
    return { phone: contactPhone?.trim() || null };
  }
}

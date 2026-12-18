"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/permissions/server";

/** The signed-in shop's address part, for building payment page links. */
export async function getAuthenticatedStoreSlug(): Promise<string> {
  const auth = await requirePermission("orders.view");
  if (!auth.ok) return "";
  const { data } = await supabaseAdmin.from("stores").select("store_slug").eq("id", auth.actor.storeId).maybeSingle();
  return data?.store_slug ?? "";
}

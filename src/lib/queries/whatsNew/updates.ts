"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireOwner } from "@/lib/permissions/server";
import { getStoreFeatureSubscription } from "@/lib/utils/getStoreFeatureSubscription";
import { hasFeature } from "@/lib/utils/planFeatures";
import { WHATS_NEW_UPDATES, type WhatsNewId } from "@/lib/whatsNew/updates";

export interface PendingUpdate {
  id: WhatsNewId;
  href: string;
}

const DAY_END = "T23:59:59Z";

/**
 * The notes this owner has not seen yet and can use: the shop's plan must include the feature, and the shop
 * must be older than the note. Only owners get them. Any failure (for example the table is not created yet)
 * returns nothing, so a missing table can never make a note repeat on every reload.
 */
export async function getUnseenUpdates(): Promise<PendingUpdate[]> {
  const auth = await requireOwner();
  if (!auth.ok) return [];
  const { userId, storeId } = auth.actor;

  try {
    const [seen, store, subscription] = await Promise.all([
      supabaseAdmin.from("dashboard_updates_seen").select("update_id").eq("user_id", userId),
      supabaseAdmin.from("stores").select("created_at").eq("id", storeId).maybeSingle(),
      getStoreFeatureSubscription(storeId),
    ]);
    if (seen.error) return [];

    const seenIds = new Set((seen.data ?? []).map((row) => row.update_id as string));
    const createdAt = store.data?.created_at ? new Date(store.data.created_at as string).getTime() : 0;

    return WHATS_NEW_UPDATES.filter(
      (update) =>
        !seenIds.has(update.id) &&
        new Date(`${update.releasedAt}${DAY_END}`).getTime() >= createdAt &&
        (!update.requiredFeature || hasFeature(subscription, update.requiredFeature)),
    ).map(({ id, href }) => ({ id, href }));
  } catch {
    return [];
  }
}

/** Remembers that this owner has seen these notes, so they are not shown again on any device. */
export async function markUpdatesSeen(ids: string[]): Promise<void> {
  const auth = await requireOwner();
  if (!auth.ok) return;
  const known = new Set<string>(WHATS_NEW_UPDATES.map((update) => update.id));
  const rows = [...new Set(ids)].filter((id) => known.has(id)).map((id) => ({ user_id: auth.actor.userId, update_id: id }));
  if (rows.length === 0) return;
  try {
    await supabaseAdmin.from("dashboard_updates_seen").upsert(rows, { onConflict: "user_id,update_id", ignoreDuplicates: true });
  } catch {
    // Seeing a note again once is better than failing the dashboard.
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { invalidateStoreFullCache } from "@/lib/queries/stores/getStoreBySlugFull";
import { getStoreSocialLinks } from "@/lib/queries/stores/getStoreSocialLinks";
import { requireOwner, logActivity } from "@/lib/permissions/server";
import type { ActionResult } from "@/lib/queries/staff/types";
import {
  cleanSocialLinks,
  legacyColumnsFromLinks,
  normalizeSocialUrl,
  MAX_SOCIAL_LINKS,
  type SocialLink,
} from "@/lib/social/socialPlatforms";

/** The owner's social links, for the Social page. */
export async function getOwnerSocialLinks(): Promise<ActionResult<SocialLink[]>> {
  const auth = await requireOwner();
  if (!auth.ok) return auth;
  return { ok: true, data: await getStoreSocialLinks(auth.actor.storeId) };
}

/** Saves the owner's list of social links and keeps the four old columns in step with it. */
export async function saveOwnerSocialLinks(input: SocialLink[]): Promise<ActionResult> {
  try {
    const auth = await requireOwner();
    if (!auth.ok) return auth;

    if (!Array.isArray(input) || input.length > MAX_SOCIAL_LINKS) {
      return { ok: false, error: `You can add up to ${MAX_SOCIAL_LINKS} links.` };
    }
    const bad = input.find((link) => !normalizeSocialUrl(String(link?.url ?? "")));
    if (bad) {
      return { ok: false, error: "Every link must be a full web address starting with https://" };
    }
    const links = cleanSocialLinks(input);

    const { error } = await supabaseAdmin
      .from("store_social_media")
      .upsert(
        {
          store_id: auth.actor.storeId,
          links,
          ...legacyColumnsFromLinks(links),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "store_id" },
      );

    if (error) {
      console.error("saveOwnerSocialLinks failed:", error);
      return {
        ok: false,
        error: "Could not save. If this keeps happening, ask support to check the database update.",
      };
    }

    // Same two caches the old save cleared: the in-memory store cache and the store layout's route cache.
    invalidateStoreFullCache(auth.actor.storeId);
    revalidatePath("/[store_slug]", "layout");

    await logActivity(auth.actor, {
      action: "store.social_links_updated",
      summary: `Updated social links (${links.length})`,
    });
    return { ok: true };
  } catch (err) {
    console.error("saveOwnerSocialLinks failed:", err);
    return { ok: false, error: "Could not save. Please try again." };
  }
}

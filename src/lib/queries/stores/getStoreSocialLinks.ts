import { supabaseAdmin } from "@/lib/supabase/admin";
import { socialLinksFromRow, type SocialLink, type SocialRow } from "@/lib/social/socialPlatforms";

/**
 * A store's social links as a list. Never throws: if the "links" column is not
 * in the database yet, it falls back to the four old columns, so the storefront
 * keeps showing what it showed before.
 */
export async function getStoreSocialLinks(storeId: string): Promise<SocialLink[]> {
  try {
    const full = await supabaseAdmin
      .from("store_social_media")
      .select("links, facebook_link, instagram_link, twitter_link, youtube_link")
      .eq("store_id", storeId)
      .maybeSingle();
    if (!full.error) return socialLinksFromRow(full.data as SocialRow | null);

    const legacy = await supabaseAdmin
      .from("store_social_media")
      .select("facebook_link, instagram_link, twitter_link, youtube_link")
      .eq("store_id", storeId)
      .maybeSingle();
    return legacy.error ? [] : socialLinksFromRow(legacy.data as SocialRow | null);
  } catch {
    return [];
  }
}

import { supabase } from "@/lib/supabase";

export interface StoreFull {
  id: string;
  store_name: string;
  store_slug: string;
  logo_url: string | null;
  banner_url: string | null;
  short_description: string | null;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  created_at: string;
  contact_email: string | null;
  contact_phone: string | null;
  business_address: string | null;
  facebook_pixel_id: string | null;
  /** The shop's own Google tags. Null when not set, or before the columns exist. */
  google_tag: StoreGoogleTag | null;
  is_active: boolean;
  social: {
    facebook_link: string | null;
    instagram_link: string | null;
    twitter_link: string | null;
    youtube_link: string | null;
  } | null;
}

export interface StoreGoogleTag {
  analyticsId: string | null;
  adsId: string | null;
  adsPurchaseLabel: string | null;
}

const cache = new Map<string, { data: StoreFull | null; ts: number }>();
const CACHE_TIME = 10 * 60 * 1000; // 10 min

/** Drops the cached entry for a store so the next storefront render refetches it. */
export function invalidateStoreFullCache(storeId: string): void {
  for (const [slug, entry] of cache) {
    if (entry.data?.id === storeId) cache.delete(slug);
  }
}

export async function getStoreBySlugFull(store_slug: string): Promise<StoreFull | null> {
  const cached = cache.get(store_slug);
  if (cached && Date.now() - cached.ts < CACHE_TIME) return cached.data;

  // fetch store
  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select(`
      id,
      store_name,
      store_slug,
      logo_url,
      banner_url,
      short_description,
      description,
      seo_title,
      seo_description,
      contact_email,
      contact_phone,
      business_address,
      created_at,
      is_active
    `)
    .eq("store_slug", store_slug)
    .single();

  if (storeError || !store) {
    // Only a genuine "no such store" (no row) is remembered. A failed request
    // (API restarting, network blip) must not be cached: it would show the
    // store as "Page Not Found" for the full cache time after the API is back.
    if (!storeError || storeError.code === "PGRST116") {
      cache.set(store_slug, { data: null, ts: Date.now() });
    }
    return null;
  }

  // fetch social + pixel settings + Google tags in parallel. The Google tag
  // columns are read on their own: if their migration has not been applied, only
  // that select fails and the storefront still loads (without the tag).
  const [{ data: social }, { data: pixelSettings }, { data: googleSettings }] = await Promise.all([
    supabase
      .from("store_social_media")
      .select("facebook_link, instagram_link, twitter_link, youtube_link")
      .eq("store_id", store.id)
      .single(),
    supabase
      .from("store_settings")
      .select("facebook_pixel_id")
      .eq("store_id", store.id)
      .single(),
    supabase
      .from("store_settings")
      .select("google_analytics_id, google_ads_id, google_ads_purchase_label")
      .eq("store_id", store.id)
      .maybeSingle(),
  ]);

  const googleTag: StoreGoogleTag | null =
    googleSettings && (googleSettings.google_analytics_id || googleSettings.google_ads_id)
      ? {
          analyticsId: googleSettings.google_analytics_id ?? null,
          adsId: googleSettings.google_ads_id ?? null,
          adsPurchaseLabel: googleSettings.google_ads_purchase_label ?? null,
        }
      : null;

  const full: StoreFull = {
    ...store,
    facebook_pixel_id: pixelSettings?.facebook_pixel_id ?? null,
    google_tag: googleTag,
    social: social ?? null,
  };

  cache.set(store_slug, { data: full, ts: Date.now() });
  return full;
}

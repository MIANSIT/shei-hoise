"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireOwner, logActivity } from "@/lib/permissions/server";
import { invalidateStoreFullCache } from "@/lib/queries/stores/getStoreBySlugFull";
import { parseAdsId, parseAdsLabel, parseAnalyticsId } from "@/lib/utils/googleTagIds";
import type { ActionResult } from "@/lib/queries/staff/types";

export interface GoogleTagSettings {
  analyticsId: string;
  adsId: string;
  adsPurchaseLabel: string;
}

const EMPTY: GoogleTagSettings = { analyticsId: "", adsId: "", adsPurchaseLabel: "" };

/** The owner's saved Google tag IDs; empty values when nothing is saved or the columns do not exist yet. */
export async function getGoogleTagSettings(): Promise<ActionResult<GoogleTagSettings>> {
  const result = await requireOwner();
  if (!result.ok) return result;

  const { data, error } = await supabaseAdmin
    .from("store_settings")
    .select("google_analytics_id, google_ads_id, google_ads_purchase_label")
    .eq("store_id", result.actor.storeId)
    .maybeSingle();

  if (error || !data) return { ok: true, data: EMPTY };
  return {
    ok: true,
    data: {
      analyticsId: data.google_analytics_id ?? "",
      adsId: data.google_ads_id ?? "",
      adsPurchaseLabel: data.google_ads_purchase_label ?? "",
    },
  };
}

/**
 * Saves the shop's Google Analytics and Google Ads IDs. Each field may be the bare ID or a pasted
 * snippet; only the ID is kept. An empty field removes that tag from the storefront.
 */
export async function saveGoogleTagSettings(input: GoogleTagSettings): Promise<ActionResult<GoogleTagSettings>> {
  try {
    const result = await requireOwner();
    if (!result.ok) return result;

    const analytics = parseAnalyticsId(String(input.analyticsId ?? ""));
    if (!analytics.ok) {
      return {
        ok: false,
        error:
          analytics.reason === "gtm"
            ? "That is a Tag Manager ID (GTM-…). Paste the Measurement ID from Google Analytics instead. It starts with G-."
            : "The Google Analytics ID should look like G-XXXXXXXXXX.",
      };
    }
    const ads = parseAdsId(String(input.adsId ?? ""));
    if (!ads.ok) return { ok: false, error: "The Google Ads ID should look like AW-123456789." };
    const label = parseAdsLabel(String(input.adsPurchaseLabel ?? ""));
    if (!label.ok) return { ok: false, error: "The purchase conversion label should look like AbC-D_efG12." };

    const saved = {
      google_analytics_id: analytics.id,
      google_ads_id: ads.id,
      // A label means nothing without its Ads account.
      google_ads_purchase_label: ads.id ? label.id : null,
    };

    const { data: updated, error } = await supabaseAdmin
      .from("store_settings")
      .update(saved)
      .eq("store_id", result.actor.storeId)
      .select("store_id")
      .maybeSingle();

    if (error || !updated) {
      return {
        ok: false,
        error: "Could not save. If this keeps happening, ask support to check the database update.",
      };
    }

    // Store pages are cached; drop those copies so the tag goes live at once.
    invalidateStoreFullCache(result.actor.storeId);
    const { data: store } = await supabaseAdmin
      .from("stores")
      .select("store_slug")
      .eq("id", result.actor.storeId)
      .maybeSingle();
    if (store?.store_slug) revalidatePath(`/${store.store_slug}`, "layout");

    await logActivity(result.actor, {
      action: "store.google_tag_updated",
      summary: saved.google_analytics_id || saved.google_ads_id ? "Updated Google tag settings" : "Removed Google tags",
    });

    return {
      ok: true,
      data: {
        analyticsId: saved.google_analytics_id ?? "",
        adsId: saved.google_ads_id ?? "",
        adsPurchaseLabel: saved.google_ads_purchase_label ?? "",
      },
    };
  } catch (err) {
    console.error("saveGoogleTagSettings failed:", err);
    return { ok: false, error: "Could not save. Please try again." };
  }
}

"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { uploadHeroSlideImage, HERO_SLIDE_BUCKET } from "@/lib/utils/heroSlideImageStorage";
import { heroSlideFieldsSchema, type HeroSlideFieldsType } from "@/lib/schema/heroSlide.schema";
import type { HeroSlide } from "@/lib/types/heroSlide";
import { getAuthorizedStoreId } from "@/lib/permissions/server";

// A flat, generous cap independent of the plan-feature gate on this page —
// stops an unbounded slide list from degrading the homepage regardless of
// plan, similar in spirit to max_images_per_product.
const MAX_SLIDES = 10;

export async function createHeroSlide(
  file: File,
  fields: HeroSlideFieldsType,
  /** Optional taller image shown on phones only. */
  mobileFile: File | null = null,
): Promise<{ success: true; slide: HeroSlide } | { success: false; error: string }> {
  const storeResult = await getAuthorizedStoreId("storefront.add");
  if (!storeResult.ok) return { success: false, error: storeResult.error };
  const storeId = storeResult.storeId;

  const payload = heroSlideFieldsSchema.parse(fields);

  const { count: currentCount } = await supabaseAdmin
    .from("store_hero_slides")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId);

  if ((currentCount ?? 0) >= MAX_SLIDES) {
    return { success: false, error: `You can have up to ${MAX_SLIDES} hero slides.` };
  }

  let uploaded: { url: string; path: string };
  try {
    uploaded = await uploadHeroSlideImage(file, storeId);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to upload slide image" };
  }

  let mobileUploaded: { url: string; path: string } | null = null;
  if (mobileFile) {
    try {
      mobileUploaded = await uploadHeroSlideImage(mobileFile, storeId);
    } catch (err) {
      await supabaseAdmin.storage.from(HERO_SLIDE_BUCKET).remove([uploaded.path]);
      return { success: false, error: err instanceof Error ? err.message : "Failed to upload phone image" };
    }
  }

  const { data: maxSort } = await supabaseAdmin
    .from("store_hero_slides")
    .select("sort_order")
    .eq("store_id", storeId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextSortOrder = (maxSort?.sort_order ?? -1) + 1;

  const { data, error } = await supabaseAdmin
    .from("store_hero_slides")
    .insert({
      store_id: storeId,
      image_url: uploaded.url,
      // Only sent when there is one, so a database without the column yet can still add slides.
      ...(mobileUploaded ? { mobile_image_url: mobileUploaded.url } : {}),
      headline: payload.headline ?? null,
      subtext: payload.subtext ?? null,
      button_text: payload.button_text ?? null,
      button_link: payload.button_link ?? null,
      button_position: payload.button_position ?? null,
      button_position_mobile: payload.button_position_mobile ?? null,
      button_new_tab: payload.button_new_tab,
      // Only sent when set, so a database without the column yet can still add slides.
      ...(payload.ends_at ? { ends_at: payload.ends_at } : {}),
      is_active: payload.is_active,
      sort_order: nextSortOrder,
    })
    .select("*")
    .single();

  if (error || !data) {
    await supabaseAdmin.storage
      .from(HERO_SLIDE_BUCKET)
      .remove([uploaded.path, ...(mobileUploaded ? [mobileUploaded.path] : [])]);
    return { success: false, error: error?.message ?? "Failed to save slide" };
  }

  return { success: true, slide: data as HeroSlide };
}

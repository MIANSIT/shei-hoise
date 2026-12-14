"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthorizedStoreId } from "@/lib/permissions/server";
import { BRANDS_NOT_IN_PLAN_ERROR, storeHasBrandsFeature } from "@/lib/queries/brands/brandAccess";

export interface ProductBrandOption {
  id: string;
  name: string;
}

export interface ProductBrandOptions {
  /** False when the store's plan has no brands: the list hides every brand control. */
  allowed: boolean;
  brands: ProductBrandOption[];
}

export interface BulkSetBrandResult {
  success: boolean;
  error?: string;
  /** Products whose brand was changed. */
  updated: number;
  /** Products that already had this brand (or none, when clearing). */
  alreadySet: number;
}

/**
 * Brands of the signed-in store for the product list's Brand filter and the
 * bulk "Set brand" picker. The brands table is service-role only, so this is
 * the read path; a plan without brands gets `allowed: false` and no brands.
 */
export async function listProductBrandOptions(): Promise<ProductBrandOptions> {
  const auth = await getAuthorizedStoreId("products.view");
  if (!auth.ok) return { allowed: false, brands: [] };
  if (!(await storeHasBrandsFeature(auth.storeId))) return { allowed: false, brands: [] };

  const { data, error } = await supabaseAdmin
    .from("brands")
    .select("id, name")
    .eq("store_id", auth.storeId)
    .order("name", { ascending: true });
  if (error) return { allowed: true, brands: [] };
  return { allowed: true, brands: (data ?? []) as ProductBrandOption[] };
}

/**
 * Puts every chosen product under one brand, or takes them out of any brand
 * when `brandId` is null. A product has a single brand, so this replaces the
 * old one. Only products and brands of the caller's own store are touched.
 */
export async function bulkSetBrand(input: {
  productIds: string[];
  brandId: string | null;
}): Promise<BulkSetBrandResult> {
  const fail = (error: string): BulkSetBrandResult => ({ success: false, error, updated: 0, alreadySet: 0 });

  const auth = await getAuthorizedStoreId("products.edit");
  if (!auth.ok) return fail(auth.error);

  const { productIds, brandId } = input;
  if (productIds.length === 0) return fail("Select at least one product.");

  try {
    if (!(await storeHasBrandsFeature(auth.storeId))) return fail(BRANDS_NOT_IN_PLAN_ERROR);

    if (brandId) {
      const { data: brand, error: brandError } = await supabaseAdmin
        .from("brands")
        .select("id")
        .eq("id", brandId)
        .eq("store_id", auth.storeId)
        .maybeSingle();
      if (brandError) throw brandError;
      if (!brand) return fail("Brand not found.");
    }

    const { data: products, error: fetchError } = await supabaseAdmin
      .from("products")
      .select("id, brand_id")
      .eq("store_id", auth.storeId)
      .in("id", productIds);
    if (fetchError) throw fetchError;

    const toChange = (products ?? []).filter((p) => (p.brand_id ?? null) !== brandId).map((p) => p.id as string);
    const alreadySet = (products ?? []).length - toChange.length;

    // One update per chunk keeps the URL of the .in() filter short for big selections.
    for (let i = 0; i < toChange.length; i += 200) {
      const { error } = await supabaseAdmin
        .from("products")
        .update({ brand_id: brandId })
        .eq("store_id", auth.storeId)
        .in("id", toChange.slice(i, i + 200));
      if (error) throw error;
    }

    return { success: true, updated: toChange.length, alreadySet };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Could not set the brand.");
  }
}

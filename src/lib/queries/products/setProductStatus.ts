"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthorizedStoreId } from "@/lib/permissions/server";
import { ProductStatus } from "@/lib/types/enums";

export interface BulkSetProductStatusResult {
  success: boolean;
  error?: string;
  /** Products whose status was changed. */
  updated: number;
  /** Products that already had this status. */
  alreadySet: number;
}

const isProductStatus = (value: string): value is ProductStatus =>
  (Object.values(ProductStatus) as string[]).includes(value);

/**
 * Puts one product of the caller's store in the given status (active products
 * are on the shop, inactive and draft ones are hidden from it).
 * @throws when the caller may not edit products, the status is unknown, or the write fails
 */
export async function setProductStatus(productId: string, status: ProductStatus): Promise<void> {
  if (!isProductStatus(status)) throw new Error("Unknown status.");
  const storeResult = await getAuthorizedStoreId("products.edit");
  if (!storeResult.ok) throw new Error(storeResult.error);

  const { error } = await supabaseAdmin
    .from("products")
    // Bringing a product back must not leave a past end date, or the expiry job would switch it off again.
    .update(status === "active" ? { status, available_until: null } : { status })
    .eq("id", productId)
    .eq("store_id", storeResult.storeId);
  if (error) throw error;
}

/** Same as setProductStatus for many products at once; only the caller's own store's products change. */
export async function bulkSetProductStatus(input: {
  productIds: string[];
  status: ProductStatus;
}): Promise<BulkSetProductStatusResult> {
  const fail = (error: string): BulkSetProductStatusResult => ({ success: false, error, updated: 0, alreadySet: 0 });

  if (!isProductStatus(input.status)) return fail("Unknown status.");
  if (input.productIds.length === 0) return fail("Select at least one product.");
  const storeResult = await getAuthorizedStoreId("products.edit");
  if (!storeResult.ok) return fail(storeResult.error);

  try {
    const { data: products, error: fetchError } = await supabaseAdmin
      .from("products")
      .select("id, status")
      .eq("store_id", storeResult.storeId)
      .in("id", input.productIds);
    if (fetchError) throw fetchError;

    const toChange = (products ?? []).filter((p) => p.status !== input.status).map((p) => p.id as string);
    const alreadySet = (products ?? []).length - toChange.length;

    // Chunked so the .in() filter of a big selection stays a short URL.
    for (let i = 0; i < toChange.length; i += 200) {
      const { error } = await supabaseAdmin
        .from("products")
        .update(input.status === "active" ? { status: input.status, available_until: null } : { status: input.status })
        .eq("store_id", storeResult.storeId)
        .in("id", toChange.slice(i, i + 200));
      if (error) throw error;
    }

    return { success: true, updated: toChange.length, alreadySet };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Could not change the status.");
  }
}

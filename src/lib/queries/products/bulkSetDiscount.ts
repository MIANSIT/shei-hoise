"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthorizedStoreId } from "@/lib/permissions/server";
import { discountFor, type BulkDiscountMode } from "@/lib/utils/bulkDiscount";

export type BulkDiscountInput = { productIds: string[] } & (
  | { action: "remove" }
  | {
      action: "set";
      mode: BulkDiscountMode;
      value: number;
      /** ISO times. Both null = a normal discount; a start (with an optional end) = a flash sale. */
      startsAt: string | null;
      endsAt: string | null;
    }
);

export interface BulkDiscountResult {
  success: boolean;
  error?: string;
  updated: number;
  /** Products left alone because the price would drop to zero or below, or they have no MRP. */
  skipped: number;
}

const NO_DISCOUNT = {
  discounted_price: null,
  discount_amount: null,
  sale_starts_at: null,
  sale_ends_at: null,
};

const fail = (error: string): BulkDiscountResult => ({ success: false, error, updated: 0, skipped: 0 });

/**
 * Puts the same discount (or flash sale) on the chosen products, or removes it.
 * MRP is never changed. Every variant is discounted from its own MRP, and any
 * discount already there is replaced.
 */
export async function bulkSetDiscount(input: BulkDiscountInput): Promise<BulkDiscountResult> {
  const storeResult = await getAuthorizedStoreId("products.edit");
  if (!storeResult.ok) return fail(storeResult.error);
  const { storeId } = storeResult;

  if (input.productIds.length === 0) return fail("Select at least one product.");
  if (input.action === "set") {
    const { mode, value, startsAt, endsAt } = input;
    if (!Number.isFinite(value) || value <= 0) return fail("Enter a discount above zero.");
    if (mode === "percent" && value >= 100) return fail("A discount can't be 100% or more.");
    if (endsAt && !startsAt) return fail("A flash sale with an end time needs a start time.");
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      return fail("The sale must end after it starts.");
    }
  }

  let updated = 0;
  let skipped = 0;
  try {
    const { data: products, error: fetchError } = await supabaseAdmin
      .from("products")
      .select("id, base_price, product_variants(id, base_price)")
      .eq("store_id", storeId)
      .in("id", input.productIds);
    if (fetchError) throw fetchError;

    const updateProduct = async (id: string, values: object) => {
      const { error } = await supabaseAdmin.from("products").update(values).eq("id", id).eq("store_id", storeId);
      if (error) throw error;
    };
    const updateVariant = async (id: string, values: object) => {
      const { error } = await supabaseAdmin.from("product_variants").update(values).eq("id", id);
      if (error) throw error;
    };

    for (const product of products ?? []) {
      const variants = product.product_variants ?? [];

      if (input.action === "remove") {
        for (const variant of variants) await updateVariant(variant.id, NO_DISCOUNT);
        await updateProduct(product.id, NO_DISCOUNT);
        updated++;
        continue;
      }

      const window = { sale_starts_at: input.startsAt, sale_ends_at: input.endsAt };
      const rows = variants.length > 0 ? variants : [product];
      const changes = rows.map((row) => ({ id: row.id, price: discountFor(row.base_price, input.mode, input.value) }));
      // All-or-nothing per product, so its variants never end up half discounted.
      if (changes.some((c) => c.price === null)) {
        skipped++;
        continue;
      }

      if (variants.length === 0) {
        await updateProduct(product.id, { ...changes[0].price, ...window });
      } else {
        for (const change of changes) await updateVariant(change.id, { ...change.price, ...window });
        // A product with variants is priced by them; a leftover product-level discount would only mislead.
        await updateProduct(product.id, NO_DISCOUNT);
      }
      updated++;
    }

    return { success: true, updated, skipped };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the discount.";
    return { success: false, error: message, updated, skipped };
  }
}

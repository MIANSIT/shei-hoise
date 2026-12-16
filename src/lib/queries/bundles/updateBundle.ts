"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { BundleType } from "@/lib/schema/bundleSchema";
import { uploadOrUpdateProductImages } from "@/lib/queries/storage/uploadProductImages";
import { validateBundleOptionGroups } from "./validateBundleOptionGroups";
import { mergeBundleItems } from "./mergeBundleItems";
import { getAuthorizedStoreId } from "@/lib/permissions/server";

/**
 * Updates a bundle's own fields and replaces its bundle_items recipe
 * wholesale (delete removed rows, update/insert the rest) — mirrors
 * updateProduct.ts's delete-then-upsert approach for variants.
 */
export async function updateBundle(data: BundleType) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- destructured only to exclude store_id from bundleData below; the trusted value comes from getAuthenticatedStoreId()
  const { id, store_id: _clientStoreId, images, bundle_items: rawItems, ...bundleData } = data;
  if (!id) throw new Error("Bundle ID is required");
  if (!rawItems?.length)
    throw new Error("❌ Add at least one product to the bundle");
  // The same product added twice is saved as one line with the quantities added up.
  const bundle_items = mergeBundleItems(rawItems);

  // id and data.store_id are caller-supplied — never trust either. Resolve
  // the caller's real store and confirm the bundle being edited belongs to it.
  const storeResult = await getAuthorizedStoreId("products.edit");
  if (!storeResult.ok) throw new Error(storeResult.error);
  const store_id = storeResult.storeId;

  const { data: existingBundle, error: ownerLookupError } = await supabaseAdmin
    .from("products")
    .select("store_id")
    .eq("id", id)
    .single();

  if (ownerLookupError || !existingBundle) throw new Error("Bundle not found");
  if (existingBundle.store_id !== store_id) {
    throw new Error("You do not have permission to update this bundle");
  }

  validateBundleOptionGroups(bundle_items);

  const componentIds = [
    ...new Set(bundle_items.map((i) => i.component_product_id)),
  ];
  const { data: nestedBundles } = await supabaseAdmin
    .from("products")
    .select("id, name")
    .in("id", componentIds)
    .eq("product_type", "bundle");
  if (nestedBundles && nestedBundles.length > 0) {
    throw new Error(
      `❌ A bundle can't contain another bundle: ${nestedBundles
        .map((b) => b.name)
        .join(", ")}`
    );
  }

  // 1️⃣ Update the bundle's own product row.
  const { error: productError } = await supabaseAdmin
    .from("products")
    .update(bundleData)
    .eq("id", id);
  if (productError) throw productError;

  // 2️⃣ Replace bundle_items wholesale: drop rows no longer referenced by
  // (component_product_id, component_variant_id), then upsert the rest.
  const { data: existingItems, error: fetchError } = await supabaseAdmin
    .from("bundle_items")
    .select("id, component_product_id, component_variant_id")
    .eq("bundle_product_id", id);
  if (fetchError) throw fetchError;

  const key = (c: string, v: string | null | undefined) => `${c}-${v || "none"}`;
  const incomingKeys = new Set(
    bundle_items.map((i) => key(i.component_product_id, i.component_variant_id))
  );
  const toDelete = (existingItems ?? [])
    .filter((e) => !incomingKeys.has(key(e.component_product_id, e.component_variant_id)))
    .map((e) => e.id);

  // Older bundles can hold the same product on two rows. The merged line now carries the total, so keep
  // the first row and drop the rest, or the quantity would be applied to every copy. Choice-group
  // alternatives are left alone.
  const groupedKeys = new Set(
    bundle_items.filter((i) => i.option_group_id).map((i) => key(i.component_product_id, i.component_variant_id))
  );
  const keptRow = new Set<string>();
  for (const e of existingItems ?? []) {
    const k = key(e.component_product_id, e.component_variant_id);
    if (!incomingKeys.has(k) || groupedKeys.has(k)) continue;
    if (keptRow.has(k)) toDelete.push(e.id);
    else keptRow.add(k);
  }

  if (toDelete.length > 0) {
    const { error } = await supabaseAdmin
      .from("bundle_items")
      .delete()
      .in("id", toDelete);
    if (error) throw error;
  }

  const existingKeys = new Set(
    (existingItems ?? []).map((e) => key(e.component_product_id, e.component_variant_id))
  );
  const toInsert = bundle_items.filter(
    (i) => !existingKeys.has(key(i.component_product_id, i.component_variant_id))
  );
  const toUpdate = bundle_items.filter((i) =>
    existingKeys.has(key(i.component_product_id, i.component_variant_id))
  );

  if (toInsert.length > 0) {
    const { error } = await supabaseAdmin.from("bundle_items").insert(
      toInsert.map((item) => ({
        bundle_product_id: id,
        component_product_id: item.component_product_id,
        component_variant_id: item.component_variant_id || null,
        quantity_needed: item.quantity_needed,
        option_group_id: item.option_group_id || null,
        option_group_label: item.option_group_label || null,
      }))
    );
    if (error) throw error;
  }

  for (const item of toUpdate) {
    let query = supabaseAdmin
      .from("bundle_items")
      .update({
        quantity_needed: item.quantity_needed,
        option_group_id: item.option_group_id || null,
        option_group_label: item.option_group_label || null,
      })
      .eq("bundle_product_id", id)
      .eq("component_product_id", item.component_product_id);
    query = item.component_variant_id
      ? query.eq("component_variant_id", item.component_variant_id)
      : query.is("component_variant_id", null);
    const { error } = await query;
    if (error) throw error;
  }

  // 3️⃣ Images
  if (images && images.length > 0) {
    const imagesToSave = images.map((img, index) => ({
      ...img,
      isPrimary: index === 0,
    }));
    await uploadOrUpdateProductImages(store_id, id, imagesToSave);
  }

  return true;
}

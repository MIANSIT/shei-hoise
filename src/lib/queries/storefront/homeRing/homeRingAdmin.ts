"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthorizedStoreId } from "@/lib/permissions/server";
import { ProductStatus } from "@/lib/types/enums";
import { HOME_RING_MAX, type HomeRingProduct } from "@/lib/types/homeRing";

interface ProductRow {
  id: string;
  name: string;
  base_price: number | string;
  discounted_price: number | string | null;
  product_images: { image_url: string; is_primary: boolean }[] | null;
}

function toRingProduct(row: ProductRow): HomeRingProduct {
  const images = row.product_images ?? [];
  const image = images.find((img) => img.is_primary) ?? images[0] ?? null;
  const discounted = row.discounted_price ? Number(row.discounted_price) : 0;
  return {
    id: row.id,
    name: row.name,
    image_url: image?.image_url ?? null,
    price: discounted > 0 ? discounted : Number(row.base_price),
  };
}

const PRODUCT_COLUMNS = "id, name, base_price, discounted_price, product_images(image_url, is_primary)";

/** The caller's current ring picks, in display order. A missing table reads as "nothing picked". */
export async function getHomeRingForAdmin(): Promise<HomeRingProduct[]> {
  const storeResult = await getAuthorizedStoreId("storefront.view");
  if (!storeResult.ok) return [];

  const { data: picks, error } = await supabaseAdmin
    .from("store_home_ring")
    .select("product_id, sort_order")
    .eq("store_id", storeResult.storeId)
    .order("sort_order", { ascending: true });
  if (error || !picks || picks.length === 0) return [];

  const { data: products } = await supabaseAdmin
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("store_id", storeResult.storeId)
    .in("id", picks.map((p) => p.product_id as string));

  const byId = new Map(((products ?? []) as unknown as ProductRow[]).map((row) => [row.id, toRingProduct(row)]));
  return picks.flatMap((p) => {
    const product = byId.get(p.product_id as string);
    return product ? [product] : [];
  });
}

/** Active products of the caller's store whose name contains `query`, for the picker. Only ones with a picture, since the ring shows pictures. */
export async function searchHomeRingProducts(query: string): Promise<HomeRingProduct[]> {
  const storeResult = await getAuthorizedStoreId("storefront.view");
  if (!storeResult.ok) return [];

  // `%` and `_` are LIKE wildcards; the owner typed a name, not a pattern.
  const term = query.trim().replace(/[%_\\]/g, (c) => `\\${c}`);
  let request = supabaseAdmin
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("store_id", storeResult.storeId)
    .eq("status", ProductStatus.ACTIVE)
    .order("created_at", { ascending: false })
    .limit(30);
  if (term) request = request.ilike("name", `%${term}%`);

  const { data, error } = await request;
  if (error || !data) return [];
  return (data as unknown as ProductRow[]).map(toRingProduct).filter((p) => p.image_url !== null);
}

/** Replaces the caller's ring with these products, in this order (at most HOME_RING_MAX). An empty list returns the page to its automatic choice. */
export async function saveHomeRing(productIds: string[]): Promise<{ success: boolean; error?: string }> {
  const storeResult = await getAuthorizedStoreId("storefront.edit");
  if (!storeResult.ok) return { success: false, error: storeResult.error };
  const storeId = storeResult.storeId;

  const ids = [...new Set(productIds)];
  if (ids.length > HOME_RING_MAX) {
    return { success: false, error: `You can pick up to ${HOME_RING_MAX} products.` };
  }

  // Only this store's own products are accepted; any other id in the list is ignored.
  let ownedIds: string[] = [];
  if (ids.length > 0) {
    const { data: owned, error: ownedError } = await supabaseAdmin
      .from("products")
      .select("id")
      .eq("store_id", storeId)
      .in("id", ids);
    if (ownedError) return { success: false, error: ownedError.message };
    const ownedSet = new Set((owned ?? []).map((row) => row.id as string));
    ownedIds = ids.filter((id) => ownedSet.has(id));
  }

  const { error: deleteError } = await supabaseAdmin.from("store_home_ring").delete().eq("store_id", storeId);
  if (deleteError) return { success: false, error: deleteError.message };

  if (ownedIds.length === 0) return { success: true };

  const { error: insertError } = await supabaseAdmin.from("store_home_ring").insert(
    ownedIds.map((productId, index) => ({ store_id: storeId, product_id: productId, sort_order: index })),
  );
  if (insertError) return { success: false, error: insertError.message };
  return { success: true };
}

import { supabase } from "@/lib/supabase";
import { getActiveProductsByIds } from "@/lib/queries/products/getActiveProductsByIds";
import type { Product } from "@/lib/types/product";
import { TOGETHER_MIN_PRODUCTS, type TogetherSet } from "@/lib/types/togetherSet";

/** A live set with its products, ready for the home page. */
export interface HomeTogetherSet {
  set: TogetherSet;
  products: Product[];
}

/**
 * Public: the store's live Better together sets with their active products, in
 * the owner's order. A set with fewer than two buyable products left is left
 * out. Returns an empty list when the table has not been created yet, so the
 * home page never fails because of this.
 * @param storeId - stores.id
 */
export async function getHomeTogetherSets(storeId: string): Promise<HomeTogetherSet[]> {
  const { data, error } = await supabase
    .from("store_together_sets")
    .select("id, store_id, name, product_ids, discount_type, discount_value, min_items, coupon_id, is_active, sort_order")
    .eq("store_id", storeId)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error || !data || data.length === 0) return [];

  const sets: TogetherSet[] = data.map((row) => ({
    id: row.id as string,
    store_id: row.store_id as string,
    name: row.name as string,
    product_ids: (row.product_ids as string[] | null) ?? [],
    discount_type: row.discount_type as TogetherSet["discount_type"],
    discount_value: Number(row.discount_value),
    min_items: row.min_items as number,
    coupon_id: (row.coupon_id as string | null) ?? null,
    is_active: true,
    sort_order: row.sort_order as number,
  }));

  const products = await getActiveProductsByIds(storeId, [...new Set(sets.flatMap((s) => s.product_ids))]);
  const byId = new Map(products.map((p) => [p.id, p]));
  return sets
    .map((set) => ({ set, products: set.product_ids.flatMap((id) => (byId.has(id) ? [byId.get(id) as Product] : [])) }))
    // A set whose coupon was deleted by hand would promise a discount that never comes: keep it hidden until the owner saves it again.
    .filter(
      (entry) =>
        entry.set.coupon_id !== null &&
        entry.products.length >= Math.max(TOGETHER_MIN_PRODUCTS, entry.set.min_items),
    );
}

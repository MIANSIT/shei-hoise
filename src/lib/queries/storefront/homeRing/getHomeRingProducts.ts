import { supabase } from "@/lib/supabase";
import { getActiveProductsByIds } from "@/lib/queries/products/getActiveProductsByIds";
import type { Product } from "@/lib/types/product";
import { HOME_RING_MAX } from "@/lib/types/homeRing";

/**
 * Public: the products the owner picked for the home page ring, in the order
 * they chose, limited to the ones that are still active. Empty when the owner
 * has picked none (the page then chooses automatically) or when the table has
 * not been created yet, so the home page never fails because of this.
 * @param storeId - stores.id
 */
export async function getHomeRingProducts(storeId: string): Promise<Product[]> {
  const { data, error } = await supabase
    .from("store_home_ring")
    .select("product_id, sort_order")
    .eq("store_id", storeId)
    .order("sort_order", { ascending: true })
    .limit(HOME_RING_MAX);

  if (error || !data || data.length === 0) return [];

  const order = new Map<string, number>(data.map((row, i) => [row.product_id as string, i]));
  const products = await getActiveProductsByIds(storeId, [...order.keys()]);
  return products.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

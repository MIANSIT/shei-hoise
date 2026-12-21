import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fetchAllPaged } from "@/lib/queries/utils/fetchAllPaged";
import { Product } from "@/lib/types/product";
import { getActiveProductsByIds } from "@/lib/queries/products/getActiveProductsByIds";

/** Only sales in this many recent days count. */
const WINDOW_DAYS = 90;
/** A product needs at least this many units sold in the window to be called a best seller. */
const MIN_UNITS_SOLD = 3;
/** Fewer best sellers than this and the section is left out rather than shown half-empty. */
const MIN_PRODUCTS_TO_SHOW = 4;
/** The ranking changes slowly, so it is recomputed at most this often (seconds). */
const RANKING_CACHE_SECONDS = 3600;

interface SoldRow {
  product_id: string | null;
  quantity: number | null;
}

/**
 * Product ids ranked by units sold in the last WINDOW_DAYS days, best first,
 * excluding cancelled and returned orders. Read with the admin client so the
 * public storefront gets a ranking without exposing order rows. Always scoped
 * to one store.
 */
async function rankBestSellerIds(storeId: string, limit: number): Promise<string[]> {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const rows = await fetchAllPaged<SoldRow>(
    (from, to) =>
      supabaseAdmin
        .from("order_items")
        .select("product_id, quantity, orders!inner(store_id, status, created_at)")
        .eq("orders.store_id", storeId)
        .gte("orders.created_at", since)
        .not("orders.status", "in", "(cancelled,returned)")
        .range(from, to) as unknown as PromiseLike<{
        data: SoldRow[] | null;
        error: { message: string } | null;
      }>,
  );

  const units = new Map<string, number>();
  for (const row of rows) {
    if (!row.product_id) continue;
    units.set(row.product_id, (units.get(row.product_id) ?? 0) + (row.quantity ?? 0));
  }

  return [...units.entries()]
    .filter(([, qty]) => qty >= MIN_UNITS_SOLD)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}

const getRankedIds = unstable_cache(rankBestSellerIds, ["best-seller-ids"], {
  revalidate: RANKING_CACHE_SECONDS,
});

/**
 * The store's best-selling active products over the last 90 days, best first.
 * Returns an empty list when fewer than four products qualify, so a young or
 * quiet store shows no section instead of a thin one. The ranking is cached
 * for an hour; the products themselves (price, stock) are read fresh.
 * @param storeId - stores.id
 * @param limit - Most products to return
 */
export async function getBestSellerProducts(storeId: string, limit: number = 8): Promise<Product[]> {
  const rankedIds = await getRankedIds(storeId, limit);
  if (rankedIds.length < MIN_PRODUCTS_TO_SHOW) return [];

  const shaped = await getActiveProductsByIds(storeId, rankedIds);

  // `in` returns rows in no particular order — restore the ranking.
  const rank = new Map(rankedIds.map((id, i) => [id, i]));
  return shaped.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
}

import { supabaseAdmin } from "@/lib/supabase/admin";
import { fetchAllPaged } from "@/lib/queries/utils/fetchAllPaged";
import type { Product } from "@/lib/types/product";

/** A sale with no start time counts sales from this many days back. */
const FALLBACK_DAYS = 30;

interface SoldRow {
  product_id: string | null;
  quantity: number | null;
  orders: { created_at: string } | { created_at: string }[] | null;
}

function orderTime(row: SoldRow): number {
  const order = Array.isArray(row.orders) ? row.orders[0] : row.orders;
  return order ? new Date(order.created_at).getTime() : 0;
}

/**
 * Units sold of each flash-sale product since its own sale began (cancelled
 * and returned orders left out). Used for the "% sold" bar, which only shows
 * what really happened: sold units against sold plus what is still on the shelf.
 * Read with the admin client so the public page gets a number without exposing
 * order rows; always scoped to one store.
 * @param storeId - stores.id
 * @param products - the flash-sale products to count
 * @returns units sold by product id; a product with no sales has no entry
 */
export async function getFlashSoldUnits(
  storeId: string,
  products: readonly Product[],
): Promise<Record<string, number>> {
  if (products.length === 0) return {};

  const fallbackStart = Date.now() - FALLBACK_DAYS * 24 * 60 * 60 * 1000;
  const startOf = new Map<string, number>();
  for (const p of products) {
    const start = p.sale_starts_at ? new Date(p.sale_starts_at).getTime() : NaN;
    startOf.set(p.id, Number.isNaN(start) ? fallbackStart : start);
  }
  const earliest = Math.min(...startOf.values());

  const rows = await fetchAllPaged<SoldRow>(
    (from, to) =>
      supabaseAdmin
        .from("order_items")
        .select("product_id, quantity, orders!inner(store_id, status, created_at)")
        .eq("orders.store_id", storeId)
        .in("product_id", [...startOf.keys()])
        .gte("orders.created_at", new Date(earliest).toISOString())
        .not("orders.status", "in", "(cancelled,returned)")
        .range(from, to) as unknown as PromiseLike<{
        data: SoldRow[] | null;
        error: { message: string } | null;
      }>,
  );

  const units: Record<string, number> = {};
  for (const row of rows) {
    if (!row.product_id) continue;
    const start = startOf.get(row.product_id);
    if (start === undefined || orderTime(row) < start) continue;
    units[row.product_id] = (units[row.product_id] ?? 0) + (row.quantity ?? 0);
  }
  return units;
}

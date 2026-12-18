/* eslint-disable @typescript-eslint/no-explicit-any */
import { unstable_cache } from "next/cache";
import { supabase } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fetchAllPaged } from "@/lib/queries/utils/fetchAllPaged";
import { Product } from "@/lib/types/product";
import { ProductStatus } from "@/lib/types/enums";
import { getBundleAvailabilityMap } from "@/lib/queries/bundles/getBundleAvailabilityMap";
import { getBundleComponentValueMap } from "@/lib/queries/bundles/getBundleComponentValueMap";
import { getBundleConfigurableMap } from "@/lib/queries/bundles/getBundleConfigurableMap";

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

  const { data: products, error } = await supabase
    .from("products")
    .select(
      `
      id,
      name,
      slug,
      description,
      base_price,
      discounted_price,
      sale_starts_at,
      sale_ends_at,
      status,
      featured,
      product_type,
      categories(id, name, slug),
      product_variants(
        id,
        variant_name,
        base_price,
        discounted_price,
        color,
        is_active,
        product_inventory(quantity_available, quantity_reserved),
        product_images(id, image_url, is_primary)
      ),
      product_images(id, image_url, is_primary),
      product_inventory(quantity_available, quantity_reserved),
      created_at
    `,
    )
    .eq("store_id", storeId)
    .eq("status", ProductStatus.ACTIVE)
    .in("id", rankedIds);

  if (error || !products) return [];

  const bundleIds = products
    .filter((p: any) => p.product_type === "bundle")
    .map((p: any) => p.id);
  const [bundleAvailabilityMap, bundleValueMap, bundleConfigurableMap] = bundleIds.length
    ? await Promise.all([
        getBundleAvailabilityMap(bundleIds),
        getBundleComponentValueMap(bundleIds),
        getBundleConfigurableMap(bundleIds),
      ])
    : [new Map<string, number>(), new Map<string, number>(), new Map<string, boolean>()];

  const shaped = products.map((p: any) => {
    const primary_image =
      p.product_images?.find((img: any) => img.is_primary) ||
      p.product_images?.[0] ||
      null;
    const baseStock =
      p.product_type === "bundle"
        ? { quantity_available: bundleAvailabilityMap.get(p.id) ?? 0, quantity_reserved: 0 }
        : p.product_inventory?.[0] || { quantity_available: 0, quantity_reserved: 0 };

    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      base_price: Number(p.base_price),
      discounted_price: p.discounted_price ? Number(p.discounted_price) : null,
      sale_starts_at: p.sale_starts_at ?? null,
      sale_ends_at: p.sale_ends_at ?? null,
      status: (p.status as ProductStatus) || ProductStatus.ACTIVE,
      featured: p.featured === true,
      product_type: p.product_type ?? "simple",
      component_value:
        p.product_type === "bundle" ? bundleValueMap.get(p.id) ?? 0 : undefined,
      bundle_has_options:
        p.product_type === "bundle" ? bundleConfigurableMap.get(p.id) ?? false : undefined,
      category: p.categories
        ? { id: p.categories.id, name: p.categories.name, slug: p.categories.slug }
        : null,
      images: p.product_images?.map((img: any) => img.image_url) || [],
      primary_image,
      product_inventory: baseStock,
      stock: baseStock.quantity_available > 0 ? baseStock : null,
      variants: (p.product_variants ?? [])
        .filter((v: any) => v.is_active)
        .map((v: any) => ({
          id: v.id,
          product_id: p.id,
          variant_name: v.variant_name,
          base_price: Number(v.base_price),
          discounted_price: v.discounted_price ? Number(v.discounted_price) : null,
          color: v.color,
          is_active: v.is_active ?? true,
          stock: v.product_inventory?.[0] || {
            quantity_available: 0,
            quantity_reserved: 0,
          },
          product_inventory: v.product_inventory?.[0],
          primary_image:
            v.product_images?.find((img: any) => img.is_primary) ||
            v.product_images?.[0] ||
            null,
          product_images: v.product_images ?? [],
        })),
      created_at: p.created_at,
    } as Product;
  });

  // `in` returns rows in no particular order — restore the ranking.
  const rank = new Map(rankedIds.map((id, i) => [id, i]));
  return shaped.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
}

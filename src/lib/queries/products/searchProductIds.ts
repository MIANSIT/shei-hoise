/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/lib/supabase";
import { scoreProductMatch } from "@/lib/utils/fuzzyMatch";

interface SearchCandidateRow {
  id: string;
  name: string;
  sku: string | null;
  description: string | null;
  short_description: string | null;
}

export interface SearchProductIdsOptions {
  statusEq?: string;
  excludeBundles?: boolean;
  categoryId?: string;
  /** Several categories at once (the shop's multi-select filter); takes precedence over categoryId. */
  categoryIds?: string[];
  /** Only products that are in no category. */
  uncategorised?: boolean;
  featured?: boolean;
  /** Only products of this brand. */
  brandId?: string;
  /** Only products with no brand. Ignored when brandId is set. */
  noBrand?: boolean;
}

function applyStructuralFilters(query: any, storeId: string, options: SearchProductIdsOptions): any {
  let q = query.eq("store_id", storeId);
  if (options.statusEq) q = q.eq("status", options.statusEq);
  if (options.excludeBundles) q = q.neq("product_type", "bundle");
  // A product sits in every category listed in category_ids (GIN-indexed).
  if (options.categoryIds?.length) q = q.overlaps("category_ids", options.categoryIds);
  else if (options.categoryId) q = q.contains("category_ids", [options.categoryId]);
  else if (options.uncategorised) q = q.is("category_id", null);
  if (options.featured !== undefined) q = q.eq("featured", options.featured);
  if (options.brandId) q = q.eq("brand_id", options.brandId);
  else if (options.noBrand) q = q.is("brand_id", null);
  return q;
}

// A safety valve, not a realistic constraint: ids are ~36 bytes each, so
// even this many is a small payload, and Postgres filters this query by the
// already-indexed store_id before it ever runs ilike over the remainder —
// cost scales with one store's own catalog, not the platform's. This exists
// so a query can never be literally unbounded, not because catalogs are
// expected to approach it.
const MAX_SUBSTRING_MATCHES = 5000;

/**
 * How well a row matches, for ranking tier 1's results (which the DB-level
 * `.or()` filter below only treats as yes/no per row). More of the typed
 * words matching wins first — otherwise a second, more generic word (e.g.
 * "step" typed after "clean") floods the result set with rows that merely
 * contain that one common word somewhere in a long description, burying the
 * actual multi-word match past whatever limit/page is showing. A match in
 * name/sku then outranks one only found in the description.
 */
function relevanceScore(
  words: string[],
  row: SearchCandidateRow,
): { matchedCount: number; bestWeight: number } {
  const fields: { text: string | null; weight: number }[] = [
    { text: row.name, weight: 0 },
    { text: row.sku, weight: 0 },
    { text: row.short_description, weight: 0.5 },
    { text: row.description, weight: 1 },
  ];

  let matchedCount = 0;
  let bestWeight = Infinity;
  for (const word of words) {
    const lower = word.toLowerCase();
    let hitWeight = Infinity;
    for (const { text, weight } of fields) {
      if (text && text.toLowerCase().includes(lower)) {
        hitWeight = Math.min(hitWeight, weight);
      }
    }
    if (hitWeight !== Infinity) {
      matchedCount++;
      bestWeight = Math.min(bestWeight, hitWeight);
    }
  }
  return { matchedCount, bestWeight };
}

/**
 * Tier 1: does ANY word in the query appear as a substring anywhere in
 * name/sku/short_description/description? Filtered in the database — Postgres
 * answers "yes/no" per row via an indexed filter, so this scales to any
 * catalog size a store ever reaches — but which rows come back says nothing
 * about how well each one matches, so relevanceScore() above ranks them
 * in-app before returning.
 *
 * This alone covers the common real-world miss this whole feature exists
 * for: a customer who types the right words in the wrong order, or only
 * remembers one distinctive word out of a longer product name.
 */
async function findSubstringMatchIds(
  storeId: string,
  words: string[],
  options: SearchProductIdsOptions,
): Promise<string[]> {
  // Each value is double-quoted (and \ and " escaped): PostgREST reads an
  // unquoted , ( ) or " as filter syntax, so a full name like
  // "Salmon, Turkey & Rice (1kg)" used to break the whole search.
  const quote = (value: string) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  // A variant's own SKU (e.g. "TSHIRT-RED-M") isn't on the parent row, so
  // resolve which products own a matching variant and match those by id too.
  const { data: variantRows } = await supabase
    .from("product_variants")
    .select("product_id, products!inner(store_id)")
    .eq("products.store_id", storeId)
    .or(words.map((word) => `sku.ilike.${quote(`%${word}%`)}`).join(","))
    .limit(MAX_SUBSTRING_MATCHES);
  const variantProductIds = new Set(
    ((variantRows ?? []) as { product_id: string }[]).map((r) => r.product_id),
  );

  const orFilter = words
    .flatMap((word) => {
      const term = quote(`%${word}%`);
      return [
        `name.ilike.${term}`,
        `sku.ilike.${term}`,
        `short_description.ilike.${term}`,
        `description.ilike.${term}`,
      ];
    })
    .concat(
      variantProductIds.size > 0
        ? [`id.in.(${[...variantProductIds].join(",")})`]
        : [],
    )
    .join(",");

  const query = applyStructuralFilters(
    supabase.from("products").select("id, name, sku, short_description, description"),
    storeId,
    options,
  ).or(orFilter).limit(MAX_SUBSTRING_MATCHES);

  const { data, error } = await query;
  if (error || !data) return [];

  const ranked = (data as SearchCandidateRow[])
    .map((row) => {
      const score = relevanceScore(words, row);
      // A variant-SKU hit counts as a name/sku-strength match.
      return variantProductIds.has(row.id)
        ? {
            id: row.id,
            matchedCount: Math.max(score.matchedCount, 1),
            bestWeight: 0,
          }
        : { id: row.id, ...score };
    })
    .sort((a, b) =>
      b.matchedCount !== a.matchedCount
        ? b.matchedCount - a.matchedCount
        : a.bestWeight - b.bestWeight,
    );

  // Typing a full product name makes every word match somewhere, and common
  // words ("cat", "for") match half the catalog. When some products contain
  // ALL the typed words, those are the ones meant — show just them. With no
  // such product (a misremembered or reordered name), fall back to the
  // best partial matches as before.
  const fullMatches = ranked.filter((row) => row.matchedCount === words.length);
  return (fullMatches.length > 0 ? fullMatches : ranked).map((row) => row.id);
}

// This tier is what genuinely needs a hard ceiling: it fetches candidates'
// text and scores each one in the app, which is real per-row work rather
// than a single indexed filter. It only ever runs when tier 1 above found
// zero substring hits for the *entire* query, which narrows when this bound
// could matter to a specific, rare intersection: a store with more than this
// many products, a search that doesn't substring-match anywhere at all, and
// the one product the customer meant sitting alphabetically past this cutoff.
// A real Postgres-side fuzzy match (e.g. `levenshtein()` from the
// fuzzystrmatch extension) would remove even that gap, but shipping an
// unverified SQL function to a live production database is a worse risk
// than this narrow, honestly-documented one — this can be revisited with
// proper testing against the real database if it ever matters in practice.
const MAX_FUZZY_CANDIDATES = 1000;

async function findFuzzyMatchIds(
  storeId: string,
  words: string[],
  options: SearchProductIdsOptions,
): Promise<string[]> {
  const query = applyStructuralFilters(
    supabase.from("products").select("id, name, sku, description, short_description"),
    storeId,
    options,
  )
    .order("name", { ascending: true })
    .limit(MAX_FUZZY_CANDIDATES);

  const { data, error } = await query;
  if (error || !data) return [];

  return (data as SearchCandidateRow[])
    .map((row) => ({
      id: row.id,
      ...scoreProductMatch(words, [
        { text: row.name, weight: 0 },
        { text: row.sku, weight: 0 },
        { text: row.short_description, weight: 0.5 },
        { text: row.description, weight: 1 },
      ]),
    }))
    .filter((r) => r.matched)
    .sort((a, b) => a.score - b.score)
    .map((r) => r.id);
}

/**
 * Resolves which of a store's product ids match `searchQuery` — used instead
 * of a single plain `ilike` filter so a reordered multi-word search still
 * finds the right product regardless of catalog size (tier 1), and a
 * genuine misspelling still finds something when nothing substring-matches
 * at all (tier 2 — see its own doc comment for the one bound that remains).
 */
export async function searchProductIds(
  storeId: string,
  searchQuery: string,
  options: SearchProductIdsOptions = {},
): Promise<string[]> {
  const words = searchQuery
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
  if (words.length === 0) return [];

  const substringMatches = await findSubstringMatchIds(storeId, words, options);
  if (substringMatches.length > 0) return substringMatches;

  return findFuzzyMatchIds(storeId, words, options);
}

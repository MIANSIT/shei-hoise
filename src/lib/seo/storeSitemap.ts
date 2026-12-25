import { createClient } from "@supabase/supabase-js";
import { fetchAllPaged } from "@/lib/queries/utils/fetchAllPaged";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getSubscriptionAccessState } from "@/lib/utils/subscriptionAccess";
import { hostToDomain } from "@/lib/customDomain/normalize";
import { getStoreBaseUrl } from "@/lib/utils/storeUrl";

/** One <url> of a sitemap. */
export interface SitemapEntry {
  url: string;
  lastModified: Date;
  changeFrequency: "daily" | "weekly" | "monthly";
  priority: number;
}

interface StoreRow {
  id: string;
  store_slug: string;
  updated_at: string | null;
}

interface DatedSlugRow {
  slug: string;
  updated_at?: string | null;
  created_at?: string | null;
}

/** Same server-only client as src/app/sitemap.ts. */
function sitemapClient() {
  return createClient(
    process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

/**
 * Server-only. Public base URL for a store's own sitemap and robots.txt.
 * On the Enterprise container the request's Host is the store's domain, even
 * before the DNS check calls it live; elsewhere storeUrl's rule applies.
 */
export async function storeSitemapBase(slug: string, host: string | null): Promise<string> {
  if (process.env.ENTERPRISE_SITES === "true") {
    const parsed = hostToDomain(host);
    if (parsed) {
      const local = parsed.domain === "localhost" || parsed.domain.startsWith("127.");
      return local ? `http://${host}` : `https://${parsed.domain}`;
    }
  }
  return getStoreBaseUrl(slug);
}

/**
 * Server-only. Every indexable page of one store, as absolute URLs under
 * `base` (its own domain, or sheihoise.com/<slug>). Null when the store is
 * not listed: unknown, inactive, not approved, or offline for an unpaid plan,
 * the same rules as the platform sitemap.
 */
export async function getStoreSitemapEntries(slug: string, base: string): Promise<SitemapEntry[] | null> {
  const supabase = sitemapClient();

  const { data: store, error } = await supabase
    .from("stores")
    .select("id, store_slug, updated_at")
    .eq("store_slug", slug)
    .eq("is_active", true)
    .in("status", ["approved", "trial"])
    .maybeSingle<StoreRow>();
  if (error || !store) return null;

  const { data: subscription } = await supabaseAdmin
    .from("store_subscriptions")
    .select("store_id, status, trial_ends_at, current_period_end")
    .eq("store_id", store.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (getSubscriptionAccessState(subscription ?? null).state === "locked") return null;

  const loadAll = async (label: string, build: (from: number, to: number) => PromiseLike<{ data: DatedSlugRow[] | null; error: { message: string } | null }>) => {
    try {
      return await fetchAllPaged<DatedSlugRow>(build);
    } catch (err) {
      console.error(`[store sitemap] Failed to fetch ${label}:`, err instanceof Error ? err.message : err);
      return [];
    }
  };

  const [products, categories] = await Promise.all([
    loadAll("products", (from, to) =>
      supabase
        .from("products")
        .select("slug, updated_at")
        .eq("store_id", store.id)
        .eq("status", "active")
        .order("id")
        .range(from, to),
    ),
    loadAll("categories", (from, to) =>
      supabase
        .from("categories")
        .select("slug, created_at")
        .eq("store_id", store.id)
        .eq("is_active", true)
        // Categories kept for the shop's own use are not browsable pages worth indexing.
        .neq("show_in_store", false)
        .order("id")
        .range(from, to),
    ),
  ]);

  const storeUpdated = store.updated_at ? new Date(store.updated_at) : new Date();
  const dated = (value: string | null | undefined) => (value ? new Date(value) : new Date());

  return [
    { url: base, lastModified: storeUpdated, changeFrequency: "daily", priority: 1.0 },
    { url: `${base}/shop`, lastModified: storeUpdated, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/about-us`, lastModified: storeUpdated, changeFrequency: "monthly", priority: 0.5 },
    ...categories.map((c): SitemapEntry => ({
      url: `${base}/category/${encodeURIComponent(c.slug)}`,
      lastModified: dated(c.created_at),
      changeFrequency: "weekly",
      priority: 0.75,
    })),
    ...products.map((p): SitemapEntry => ({
      url: `${base}/product/${p.slug}`,
      lastModified: dated(p.updated_at),
      changeFrequency: "weekly",
      priority: 0.7,
    })),
  ];
}

const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** The entries as a sitemap XML document. */
export function sitemapXml(entries: readonly SitemapEntry[]): string {
  const urls = entries
    .map(
      (e) =>
        `<url><loc>${xmlEscape(e.url)}</loc><lastmod>${e.lastModified.toISOString()}</lastmod>` +
        `<changefreq>${e.changeFrequency}</changefreq><priority>${e.priority.toFixed(2)}</priority></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getStoreFeatureSubscription } from "@/lib/utils/getStoreFeatureSubscription";
import { hasFeature } from "@/lib/utils/planFeatures";
import { domainStatus, getServerPublicIp, inspectDomainDns } from "./dns";
import { CUSTOM_DOMAIN_FEATURE } from "./types";

/**
 * Server-only. Which shops have their own domain, read from the database and
 * kept in memory for a minute. Used by src/proxy.ts on every request, by the
 * Caddy certificate check and by storefront URLs, so it never throws: if the
 * database cannot be read (or the column does not exist yet), the last good
 * copy is used, or no domains at all.
 */

export interface DomainSite {
  storeId: string;
  slug: string;
  domain: string;
  /** DNS points at this server, so the domain can get a certificate and take over from sheihoise.com/<slug>. */
  live: boolean;
}

export interface DomainIndex {
  bySlug: ReadonlyMap<string, DomainSite>;
  byDomain: ReadonlyMap<string, DomainSite>;
}

const TTL_MS = 60_000;
const EMPTY: DomainIndex = { bySlug: new Map(), byDomain: new Map() };

/** When the in-memory copy was last refreshed; null until the first load finishes. */
let loadedAt: number | null = null;
let lastGood: DomainIndex = EMPTY;
/** The refresh running now, so concurrent requests share one. */
let inFlight: Promise<DomainIndex> | null = null;
/** An owner changed a domain while a refresh was running: that one may have read the old rows. */
let rerun = false;

async function isLive(domain: string, serverIp: string | null): Promise<boolean> {
  if (!serverIp) return false;
  const report = await inspectDomainDns(domain);
  // No DNS answer this minute says nothing new: keep what we knew.
  if (report.failed) return lastGood.byDomain.get(domain)?.live ?? false;
  return domainStatus(report, serverIp) === "connected";
}

async function build(): Promise<DomainIndex> {
  const { data, error } = await supabaseAdmin
    .from("stores")
    .select("id, store_slug, custom_domain")
    .not("custom_domain", "is", null);
  if (error) throw new Error(error.message);

  const serverIp = getServerPublicIp();
  const rows = (data ?? []) as { id: string; store_slug: string; custom_domain: string }[];
  const sites = await Promise.all(
    rows.map(async (row): Promise<DomainSite | null> => {
      // A shop that left the plan keeps the saved domain, but it stops working.
      if (!hasFeature(await getStoreFeatureSubscription(row.id), CUSTOM_DOMAIN_FEATURE)) return null;
      return {
        storeId: row.id,
        slug: row.store_slug,
        domain: row.custom_domain,
        live: await isLive(row.custom_domain, serverIp),
      };
    }),
  );

  const bySlug = new Map<string, DomainSite>();
  const byDomain = new Map<string, DomainSite>();
  for (const site of sites) {
    if (!site) continue;
    bySlug.set(site.slug, site);
    byDomain.set(site.domain, site);
  }
  return { bySlug, byDomain };
}

function refresh(): Promise<DomainIndex> {
  if (!inFlight) {
    inFlight = build()
      .then((index) => {
        lastGood = index;
        return index;
      })
      .catch(() => lastGood)
      .finally(() => {
        loadedAt = Date.now();
        inFlight = null;
        if (rerun) {
          rerun = false;
          void refresh();
        }
      });
  }
  return inFlight;
}

/**
 * All shops with their own domain on a plan that includes it.
 *
 * Only the very first call in a process waits for the database. After that it
 * answers at once from memory and, when the copy is over a minute old, starts
 * a refresh in the background: proxy.ts calls this on every storefront
 * request, so a slow database or DNS answer must never hold a shopper up.
 */
export function getDomainIndex(): Promise<DomainIndex> {
  if (loadedAt === null) return refresh();
  if (Date.now() - loadedAt >= TTL_MS) void refresh();
  return Promise.resolve(lastGood);
}

/** Refresh the in-memory copy in this process now, after an owner saves or checks a domain. */
export function invalidateDomainIndex(): void {
  if (inFlight) rerun = true;
  else void refresh();
}

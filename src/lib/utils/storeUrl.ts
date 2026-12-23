import { getDomainIndex } from "@/lib/customDomain/domainIndex";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

/**
 * Server-only. Absolute public URL of a store's home page, without a trailing
 * slash: `https://acme.com.bd` for a shop whose own domain is live, otherwise
 * `https://sheihoise.com/acme`. Append a path ("/shop") to link inside the store.
 */
export async function getStoreBaseUrl(slug: string): Promise<string> {
  const site = (await getDomainIndex()).bySlug.get(slug);
  return site?.live ? `https://${site.domain}` : `${SITE_URL}/${slug}`;
}

/**
 * Server-only. Absolute public URL of a storefront page, for canonicals,
 * social tags, feeds and links in emails.
 *
 * @param slug  the store's `store_slug`
 * @param path  path inside the store, starting with "/" (or "" for the home page)
 */
export async function storeUrl(slug: string, path = ""): Promise<string> {
  return `${await getStoreBaseUrl(slug)}${path}`;
}

/** Server-only. True when the store is served on its own domain, not under sheihoise.com. */
export async function isOnOwnDomain(slug: string): Promise<boolean> {
  return (await getDomainIndex()).bySlug.get(slug)?.live === true;
}

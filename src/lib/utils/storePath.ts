/**
 * Paths inside a storefront, right for the domain the page is on.
 *
 * On sheihoise.com a store lives under its slug: /acme/shop. On the store's
 * own domain (the Enterprise container, ENTERPRISE_SITES=true) the slug is
 * implied by the domain, so the same page is /shop. src/proxy.ts maps the
 * short paths back to /acme/...; links built here keep the slug out of the
 * address bar, which a server redirect alone cannot do for in-app navigation.
 *
 * Works in server and client code. The server reads the env; the browser gets
 * the same answer from <StoreDomainMode> in the store layout, which renders
 * before any link below it, so server and client HTML agree.
 */

let clientOwnDomain = false;

/** Set by StoreDomainMode while rendering the store layout. Client only. */
export function setOwnDomainMode(ownDomain: boolean): void {
  clientOwnDomain = ownDomain;
}

/** True when the page is served on the store's own domain. */
export function isOwnDomainMode(): boolean {
  if (typeof window === "undefined") return process.env.ENTERPRISE_SITES === "true";
  return clientOwnDomain;
}

/**
 * Prefix for a path inside the store: "" on its own domain, "/<slug>" on
 * sheihoise.com. Use before a path that starts with "/":
 * `${storeBase(slug)}/shop`.
 */
export function storeBase(slug: string | null | undefined): string {
  return isOwnDomainMode() ? "" : `/${slug}`;
}

/** The store's home page: "/" on its own domain, "/<slug>" on sheihoise.com. */
export function storeHome(slug: string | null | undefined): string {
  return isOwnDomainMode() ? "/" : `/${slug}`;
}

const PLATFORM_HOSTS: readonly string[] = (() => {
  const hosts = ["sheihoise.com", "www.sheihoise.com"];
  try {
    const own = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").host;
    if (own && !hosts.includes(own)) hosts.push(own);
  } catch {
    // no NEXT_PUBLIC_SITE_URL: the defaults above are enough
  }
  return hosts;
})();

/**
 * A link an owner typed (banner or slide button) such as
 * "https://sheihoise.com/acme/shop" or "/acme/shop", made local on the store's
 * own domain ("/shop"), so it neither leaves the domain nor shows the slug.
 * Any other link, and every link on sheihoise.com, is returned unchanged.
 */
export function storeLink(slug: string, href: string): string {
  if (!isOwnDomainMode()) return href;
  let path = href;
  const abs = href.match(/^https?:\/\/([^/?#]+)(.*)$/i);
  if (abs) {
    if (!PLATFORM_HOSTS.includes(abs[1].toLowerCase())) return href;
    path = abs[2] || "/";
  }
  const m = path.match(/^\/([^/?#]+)(.*)$/);
  if (!m || m[1] !== slug) return href;
  const rest = m[2];
  return rest.startsWith("/") ? rest : `/${rest}`;
}

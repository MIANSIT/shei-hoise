const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export type NormalizedDomain = { ok: true; domain: string } | { ok: false };

/**
 * Turns what an owner types ("https://www.Shop.com/", "shop.com") into the
 * stored form: lowercase, no protocol, path, port, trailing dot or "www.".
 * Same rule as the `stores_custom_domain_format` check in the database.
 */
export function normalizeDomain(input: string): NormalizedDomain {
  let value = input.trim().toLowerCase();
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  value = value.split(/[/?#]/)[0] ?? "";
  value = value.replace(/:\d+$/, "").replace(/\.$/, "");
  if (value.startsWith("www.")) value = value.slice(4);
  if (value.length === 0 || value.length > 253 || !DOMAIN_RE.test(value)) return { ok: false };
  return { ok: true, domain: value };
}

/** The host part of a Host header, lowercase, without port or "www.". */
export function hostToDomain(host: string | null): { domain: string; isWww: boolean } | null {
  if (!host) return null;
  const bare = host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (!bare) return null;
  const isWww = bare.startsWith("www.");
  return { domain: isWww ? bare.slice(4) : bare, isWww };
}

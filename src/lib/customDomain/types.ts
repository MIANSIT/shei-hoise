/** Plan flag for a shop's own domain (Enterprise). Same key as the menu and FeatureGatedPage. */
export const CUSTOM_DOMAIN_FEATURE = "custom_domain";

/**
 * What the domain's DNS says right now.
 * - `connected`: the A record points only at our server, and there is no AAAA record.
 * - `no_records`: no A record for the domain yet.
 * - `points_elsewhere`: an A record points at another server (or a Cloudflare proxy).
 * - `has_ipv6`: an AAAA record exists. The certificate check prefers IPv6, and the server has none.
 * - `lookup_failed`: DNS did not answer. Try again later.
 */
export type DomainStatus = "connected" | "no_records" | "points_elsewhere" | "has_ipv6" | "lookup_failed";

export interface DnsReport {
  /** IPv4 addresses of the domain itself. */
  apexIps: string[];
  /** IPv6 addresses of the domain itself. */
  apexIpv6: string[];
  /** IPv4 addresses of www.<domain>, after following a CNAME. */
  wwwIps: string[];
  /** True when DNS gave no answer at all (timeout, server failure). */
  failed: boolean;
}

/** Error codes the dashboard turns into words (translations `customDomain.errors`). */
export type CustomDomainError =
  | "not_in_plan"
  | "invalid_domain"
  | "platform_domain"
  | "taken"
  | "not_set_up"
  | "save_failed";

export interface CustomDomainState {
  /** The saved domain, or null when none is set. */
  domain: string | null;
  /** The IP address the A record must point at. Null when the server is not set up for own domains. */
  serverIp: string | null;
  /** Null when no domain is saved. */
  status: DomainStatus | null;
  /** What the domain's A record points at today. */
  apexIps: string[];
  /** www.<domain> points at our server too. */
  wwwConnected: boolean;
}

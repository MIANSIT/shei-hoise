import { Resolver } from "node:dns/promises";
import type { DnsReport, DomainStatus } from "./types";

/** Server-only. The public IPv4 address shops point their A record at (env SERVER_PUBLIC_IP). */
export function getServerPublicIp(): string | null {
  const ip = process.env.SERVER_PUBLIC_IP?.trim();
  return ip ? ip : null;
}

const NO_DATA_CODES = new Set(["ENOTFOUND", "ENODATA", "NXDOMAIN"]);

async function resolveOrEmpty(resolver: Resolver, kind: "A" | "AAAA", name: string): Promise<string[] | null> {
  try {
    return kind === "A" ? await resolver.resolve4(name) : await resolver.resolve6(name);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? "";
    // "No such record" is an answer. Anything else (timeout, refused) is not.
    return NO_DATA_CODES.has(code) ? [] : null;
  }
}

/** Looks up the domain's A and AAAA records and www's A records (following a CNAME). */
export async function inspectDomainDns(domain: string): Promise<DnsReport> {
  const resolver = new Resolver({ timeout: 3000, tries: 2 });
  const [apexIps, apexIpv6, wwwIps] = await Promise.all([
    resolveOrEmpty(resolver, "A", domain),
    resolveOrEmpty(resolver, "AAAA", domain),
    resolveOrEmpty(resolver, "A", `www.${domain}`),
  ]);
  return {
    apexIps: apexIps ?? [],
    apexIpv6: apexIpv6 ?? [],
    wwwIps: wwwIps ?? [],
    failed: apexIps === null,
  };
}

/** What the DNS report means for a shop whose server is at `serverIp`. */
export function domainStatus(report: DnsReport, serverIp: string): DomainStatus {
  if (report.failed) return "lookup_failed";
  if (report.apexIps.length === 0) return "no_records";
  if (report.apexIps.some((ip) => ip !== serverIp)) return "points_elsewhere";
  if (report.apexIpv6.length > 0) return "has_ipv6";
  return "connected";
}

/** www.<domain> points only at our server. */
export function wwwConnected(report: DnsReport, serverIp: string): boolean {
  return report.wwwIps.length > 0 && report.wwwIps.every((ip) => ip === serverIp);
}

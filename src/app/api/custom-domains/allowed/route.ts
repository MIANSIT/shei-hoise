import { getDomainIndex } from "@/lib/customDomain/domainIndex";
import { hostToDomain } from "@/lib/customDomain/normalize";

export const dynamic = "force-dynamic";

/**
 * Caddy's on-demand TLS "ask" check (docker/volumes/proxy/Caddyfile): Caddy
 * only requests a certificate for a domain this answers 200 for. Without it,
 * anyone pointing a domain at the server could make it request certificates.
 *
 * Yes for a shop's own domain (and its www.) while the plan includes it and
 * its DNS points here. Says nothing else.
 */
export async function GET(req: Request) {
  try {
    const host = hostToDomain(new URL(req.url).searchParams.get("domain"));
    if (!host) return new Response(null, { status: 400 });

    const site = (await getDomainIndex()).byDomain.get(host.domain);
    return new Response(null, { status: site?.live ? 200 : 404 });
  } catch {
    return new Response(null, { status: 500 });
  }
}

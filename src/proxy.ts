import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getDomainIndex } from "@/lib/customDomain/domainIndex";
import { hostToDomain } from "@/lib/customDomain/normalize";

/**
 * Routes shops' own domains onto the shared storefront. The domain is set by
 * the owner in the dashboard (stores.custom_domain); see docker/ENTERPRISE_SITES.md.
 *
 * Main app: once a shop's domain is live, sheihoise.com/<slug>/* redirects
 * there (307, so browsers don't keep it if the domain goes). Nothing else changes.
 *
 * Enterprise container (ENTERPRISE_SITES=true): every request arrives on some
 * shop's own domain. The Host header picks the shop, then "/shop" is served by
 * "/<slug>/shop" and "/" by "/<slug>" (the shop's landing page). Paths already
 * starting with "/<slug>" (the storefront's own links) redirect to the path
 * without it, so the address bar shows "/shop", not "/<slug>/shop". Platform pages (dashboard, sign-up, ...) go to sheihoise.com.
 */

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** Top-level platform routes that do not belong on a shop's own domain. */
const PLATFORM_ROUTES: ReadonlySet<string> = new Set([
  "dashboard",
  "admin-login",
  "onboarding",
  "sign-up",
  "stores",
  "about",
  "contact-us",
  "help-center",
  "facebook-sellers",
  "auth",
]);

/** Served as-is on every domain. */
const PASSTHROUGH_ROUTES: ReadonlySet<string> = new Set(["health-check"]);

/** In `next dev`, which shop localhost pretends to be (ENTERPRISE_DEV_SLUG), to work on a landing page. */
function devSlug(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  return process.env.ENTERPRISE_DEV_SLUG?.trim() || null;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const firstSegment = pathname.split("/")[1] ?? "";

  if (process.env.ENTERPRISE_SITES !== "true") {
    if (!firstSegment || PLATFORM_ROUTES.has(firstSegment)) return NextResponse.next();
    const site = (await getDomainIndex()).bySlug.get(firstSegment);
    if (!site?.live) return NextResponse.next();

    const rest = pathname.slice(firstSegment.length + 1) || "/";
    // 307, not 308: browsers cache a permanent redirect for good, so if the
    // shop later drops its domain or leaves the plan, past visitors would keep
    // being sent to a domain that no longer serves it.
    return NextResponse.redirect(`https://${site.domain}${rest}${search}`, 307);
  }

  if (PASSTHROUGH_ROUTES.has(firstSegment)) return NextResponse.next();

  let slug = devSlug();
  if (!slug) {
    const host = hostToDomain(request.headers.get("host"));
    const site = host ? (await getDomainIndex()).byDomain.get(host.domain) : undefined;
    if (!site) return new NextResponse("Not found", { status: 404 });
    if (host?.isWww) {
      return NextResponse.redirect(`https://${site.domain}${pathname}${search}`, 308);
    }
    slug = site.slug;
  }

  // The storefront builds its links as "/<slug>/...", which is right on
  // sheihoise.com but shows the slug twice on the shop's own domain
  // (pawfectbd.com/pawfectbd/shop). Send those to the clean path; the rewrite
  // below then serves it. The client router follows the redirect and shows the
  // clean URL, so links need no change. 307 in dev so the browser does not
  // cache a redirect on localhost.
  if (firstSegment === slug) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(slug.length + 1) || "/";
    return NextResponse.redirect(url, devSlug() ? 307 : 308);
  }

  if (PLATFORM_ROUTES.has(firstSegment)) {
    return NextResponse.redirect(`${SITE_URL}${pathname}${search}`, 307);
  }

  const url = request.nextUrl.clone();
  url.pathname = `/${slug}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip API routes, Next internals and files with an extension (public/
  // assets, robots.txt, sitemap.xml, icons).
  matcher: [
    "/((?!api/|_next/|.*\\.[A-Za-z0-9]+$).*)",
    // On a shop's own domain these two are the shop's (src/app/[store_slug]/
    // sitemap.xml and robots.txt); on sheihoise.com the proxy lets them through.
    "/sitemap.xml",
    "/robots.txt",
  ],
};

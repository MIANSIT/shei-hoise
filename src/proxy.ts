import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getDomainIndex } from "@/lib/customDomain/domainIndex";
import { hostToDomain } from "@/lib/customDomain/normalize";

/**
 * Routes shops' own domains onto the shared storefront. The domain is set by
 * the owner in the dashboard (stores.custom_domain); see docker/ENTERPRISE_SITES.md.
 *
 * Main app: once a shop's domain is live, sheihoise.com/<slug>/* redirects
 * there. Nothing else changes.
 *
 * Enterprise container (ENTERPRISE_SITES=true): every request arrives on some
 * shop's own domain. The Host header picks the shop, then "/shop" is served by
 * "/<slug>/shop" and "/" by "/<slug>" (the shop's landing page). Paths already
 * starting with "/<slug>" pass through, so the storefront's slug-prefixed links
 * keep working. Platform pages (dashboard, sign-up, ...) go to sheihoise.com.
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
    return NextResponse.redirect(`https://${site.domain}${rest}${search}`, 308);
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

  if (firstSegment === slug) return NextResponse.next();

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
  matcher: ["/((?!api/|_next/|.*\\.[A-Za-z0-9]+$).*)"],
};

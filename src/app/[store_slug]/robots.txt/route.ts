import { storeSitemapBase } from "@/lib/seo/storeSitemap";

/**
 * robots.txt for a store's own domain (src/proxy.ts sends /robots.txt here).
 * Points crawlers at that domain's own sitemap, and keeps them out of the
 * pages that are personal or only make sense mid-purchase.
 */
export async function GET(req: Request, { params }: { params: Promise<{ store_slug: string }> }) {
  try {
    const { store_slug } = await params;
    const base = await storeSitemapBase(store_slug, req.headers.get("host"));
    const body = [
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /checkout",
      "Disallow: /confirm-order",
      "Disallow: /order-status",
      "Disallow: /my-profile",
      "Disallow: /pay/",
      "Disallow: /review/",
      "",
      `Sitemap: ${base}/sitemap.xml`,
      "",
    ].join("\n");
    return new Response(body, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
    });
  } catch (error) {
    console.error("[store robots]", error instanceof Error ? error.message : error);
    return new Response("User-agent: *\nAllow: /\n", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
}

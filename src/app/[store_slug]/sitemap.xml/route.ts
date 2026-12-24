import { getStoreSitemapEntries, sitemapXml, storeSitemapBase } from "@/lib/seo/storeSitemap";

/**
 * One store's own sitemap. On a store's own domain src/proxy.ts sends
 * /sitemap.xml here, so Google gets that domain's pages under that domain
 * (a sitemap may only list URLs on its own host). sheihoise.com's sitemap
 * leaves these stores out.
 */
export async function GET(req: Request, { params }: { params: Promise<{ store_slug: string }> }) {
  try {
    const { store_slug } = await params;
    const base = await storeSitemapBase(store_slug, req.headers.get("host"));
    const entries = await getStoreSitemapEntries(store_slug, base);
    if (!entries) return new Response("Not found", { status: 404 });

    return new Response(sitemapXml(entries), {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        // Same freshness as the platform sitemap (revalidate = 3600).
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("[store sitemap]", error instanceof Error ? error.message : error);
    return new Response("Sitemap unavailable", { status: 500 });
  }
}

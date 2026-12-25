import { storeLink } from "@/lib/utils/storePath";
import Image from "next/image";
import Link from "next/link";
import type { PromoBanner } from "@/lib/types/promoBanner";

interface PromoBannerSplitProps {
  banners: PromoBanner[];
  /** Used as the image alt when a banner has no headline of its own. */
  storeName: string;
  /** Lets owner-typed button links stay on the store's own domain (storeLink). */
  storeSlug: string;
}

/**
 * Admin-managed promo banners (e.g. "New Arrivals" / "Best Sellers") as a
 * pair of compact cards — image on top, text below (not overlaid), so this
 * reads as a small "card" like the rest of the homepage rather than a big
 * full-bleed hero-style banner. Shows only the first 2 active banners,
 * ordered by sort_order — a single banner still gets a full-width treatment
 * rather than an awkward half-empty row.
 */
export function PromoBannerSplit({ banners, storeName, storeSlug }: PromoBannerSplitProps) {
  const shown = banners.slice(0, 2);
  if (shown.length === 0) return null;

  return (
    <section className="py-8 sm:py-12 bg-muted/40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-5 sm:mb-9">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.28em] text-stone-400 dark:text-gray-500 mb-1 sm:mb-1.5">
            Don&apos;t Miss Out
          </p>
          <h2 className="text-lg sm:text-[1.75rem] font-black text-stone-900 dark:text-white tracking-tight leading-none">
            Special Offers
          </h2>
        </div>

        <div className={`grid gap-4 sm:gap-5 ${shown.length === 2 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
          {shown.map((banner, i) => {
            const hasText = !!(banner.subtext || banner.headline || (banner.button_text && banner.button_link));
            const alt = banner.headline || `${storeName} – special offer ${i + 1}`;
            const single = shown.length === 1;
            const sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 540px";

            if (!hasText) {
              return (
                <div key={banner.id} className="relative aspect-16/9 rounded-2xl overflow-hidden border border-border bg-card hover:shadow-md transition-shadow duration-300">
                  <Image src={banner.image_url} alt={alt} fill className="object-cover" sizes={sizes} />
                </div>
              );
            }

            if (single) {
              // One banner: a full-width band in the store's colour. The colour
              // fills the row, so the poster beside big type never leaves a blank gap.
              return (
                <div
                  key={banner.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-10 rounded-2xl p-4 sm:p-6 bg-linear-to-r from-primary to-primary-hover text-primary-foreground shadow-md"
                >
                  <div className="relative aspect-4/3 w-full sm:w-80 lg:w-96 shrink-0 overflow-hidden rounded-xl ring-1 ring-black/10">
                    <Image src={banner.image_url} alt={alt} fill className="object-cover" sizes={sizes} />
                  </div>
                  <div className="flex flex-1 flex-col items-start gap-2 sm:pr-6">
                    {banner.subtext && (
                      <p className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-primary-foreground/80">
                        {banner.subtext}
                      </p>
                    )}
                    {banner.headline && (
                      <h3 className="text-2xl sm:text-4xl font-black leading-tight tracking-tight">{banner.headline}</h3>
                    )}
                    {banner.button_text && banner.button_link && (
                      <Link
                        href={storeLink(storeSlug, banner.button_link)}
                        className="mt-3 inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-white text-stone-900 text-sm sm:text-base font-bold shadow-sm hover:bg-stone-100 active:scale-95 transition-all duration-200"
                      >
                        {banner.button_text} →
                      </Link>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={banner.id}
                className="flex flex-col sm:flex-row overflow-hidden rounded-2xl border border-primary/15 bg-primary/5 hover:shadow-md transition-shadow duration-300"
              >
                {/* Keeps the banner's 4:3 shape at every size so none of its text is cropped away. */}
                <div className="relative aspect-4/3 shrink-0 sm:w-[45%]">
                  <Image src={banner.image_url} alt={alt} fill className="object-cover" sizes={sizes} />
                </div>

                <div className="flex flex-1 flex-col justify-center gap-1 p-5 sm:p-8">
                  {banner.subtext && (
                    <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      {banner.subtext}
                    </p>
                  )}
                  {banner.headline && (
                    <h3 className="font-black text-foreground leading-tight tracking-tight text-lg sm:text-2xl">
                      {banner.headline}
                    </h3>
                  )}
                  {banner.button_text && banner.button_link && (
                    <Link
                      href={storeLink(storeSlug, banner.button_link)}
                      className="mt-3 inline-flex w-fit items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-bold shadow-sm hover:bg-primary-hover active:scale-95 transition-all duration-200"
                    >
                      {banner.button_text} →
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

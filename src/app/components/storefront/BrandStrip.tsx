"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import type { StorefrontBrand } from "@/lib/types/brand";
import { useScrollEdgeHints } from "@/lib/hook/useScrollEdgeHints";

interface BrandStripProps {
  brands: StorefrontBrand[];
  storeSlug: string;
}

/** First letter of the brand name, shown in place of a missing logo. */
function Monogram({ name, size }: { name: string; size: "sm" | "lg" }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-primary/10 font-extrabold text-primary ${
        size === "lg"
          ? "h-14 w-14 text-2xl sm:h-16 sm:w-16 sm:text-3xl"
          : "h-5 w-5 text-[11px]"
      }`}
    >
      {initial}
    </span>
  );
}

/**
 * A single horizontally-scrollable row of brand logo tiles on the storefront
 * home page, each linking to the shop filtered by that brand. (The shop page
 * itself picks brands in its filter drawer.)
 */
export function BrandStrip({ brands, storeSlug }: BrandStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);
  useScrollEdgeHints(scrollRef, brands.length);

  const measure = () => {
    const el = scrollRef.current;
    if (!el) return;
    setOverflowing(el.scrollWidth > el.clientWidth + 1);
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  };

  // ResizeObserver (not a resize listener) so the row is measured after the
  // browser's own layout; the arrows show only once the row really overflows.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [brands.length]);

  const scroll = (direction: 1 | -1) => {
    scrollRef.current?.scrollBy({ left: direction * 260, behavior: "smooth" });
  };

  if (brands.length === 0) return null;

  return (
    <div className="relative">
      {overflowing && !atStart && (
        <div className="pointer-events-none absolute -left-4 top-1 bottom-3 z-10 hidden items-center sm:flex">
          <button
            type="button"
            onClick={() => scroll(-1)}
            aria-label="Scroll brands left"
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-md transition-colors hover:bg-accent"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      )}
      {overflowing && !atEnd && (
        <div className="pointer-events-none absolute -right-4 top-1 bottom-3 z-10 hidden items-center sm:flex">
          <button
            type="button"
            onClick={() => scroll(1)}
            aria-label="Scroll brands right"
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-md transition-colors hover:bg-accent"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={measure}
        className="scroll-fade-x flex gap-3 overflow-x-auto scroll-smooth p-1 pb-3 sm:gap-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {brands.map((brand, i) => (
          <Link
            key={brand.id}
            href={`/${storeSlug}/shop?brand=${encodeURIComponent(brand.slug)}`}
            className="group flex w-28 shrink-0 flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 text-center transition-all duration-300 hover:-translate-y-0.5 hover:border-primary hover:shadow-md sm:w-32"
          >
            <div className="relative flex h-14 w-full items-center justify-center sm:h-16">
              {brand.logo_url ? (
                <Image
                  src={brand.logo_url}
                  alt={brand.name}
                  fill
                  // Tiles visible on a phone start loading with the page, at low priority
                  // so they never hold up the hero image (LCP). The rest lazy-load.
                  {...(i < 3
                    ? { loading: "eager", fetchPriority: "low" }
                    : { loading: "lazy" })}
                  className="object-contain transition-transform duration-300 group-hover:scale-105"
                  sizes="128px"
                />
              ) : (
                <Monogram name={brand.name} size="lg" />
              )}
            </div>
            <p className="line-clamp-1 w-full text-[12.5px] font-bold leading-snug tracking-tight text-foreground sm:text-[13px]">
              {brand.name}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

"use client";
import { storeBase } from "@/lib/utils/storePath";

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

/** How fast the row drifts, in pixels per second — slow enough to feel calm. */
const DRIFT_PX_PER_SECOND = 40;
/** After a touch, a swipe or an arrow click the drift waits this long before it resumes. */
const RESUME_AFTER_MS = 3500;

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

interface BrandTileProps {
  brand: StorefrontBrand;
  storeSlug: string;
  index: number;
  /** The looping copy of the row: hidden from screen readers and the tab order. */
  duplicate?: boolean;
}

function BrandTile({ brand, storeSlug, index, duplicate = false }: BrandTileProps) {
  return (
    <Link
      href={`${storeBase(storeSlug)}/shop?brand=${encodeURIComponent(brand.slug)}`}
      aria-hidden={duplicate || undefined}
      tabIndex={duplicate ? -1 : undefined}
      className="group flex w-28 shrink-0 flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 text-center transition-all duration-300 hover:-translate-y-0.5 hover:border-primary hover:shadow-md sm:w-32"
    >
      <div className="relative flex h-14 w-full items-center justify-center sm:h-16">
        {brand.logo_url ? (
          <Image
            src={brand.logo_url}
            alt={duplicate ? "" : brand.name}
            fill
            // Tiles visible on a phone start loading with the page, at low priority
            // so they never hold up the hero image (LCP). The rest lazy-load.
            {...(!duplicate && index < 3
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
  );
}

/**
 * A single horizontally-scrollable row of brand logo tiles on the storefront
 * home page, each linking to the shop filtered by that brand. (The shop page
 * itself picks brands in its filter drawer.)
 *
 * When there are more brands than fit, the row drifts slowly to the left and
 * loops forever (a second, hidden copy of the tiles follows the first). It
 * stands still while the pointer is over it, while it has keyboard focus, for a
 * few seconds after a touch / swipe / arrow click, while it is off screen, and
 * always for people who asked their device to reduce motion.
 */
export function BrandStrip({ brands, storeSlug }: BrandStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [loop, setLoop] = useState(false);
  useScrollEdgeHints(scrollRef, brands.length);

  // Drift state lives in refs: it changes every frame and must not re-render.
  const hoveringRef = useRef(false);
  const focusedRef = useRef(false);
  const pausedUntilRef = useRef(0);
  const visibleRef = useRef(true);

  const pauseForAWhile = () => {
    pausedUntilRef.current = performance.now() + RESUME_AFTER_MS;
  };

  // Server and first paint stay still (and without the copy); motion starts only once the
  // browser confirms the visitor has not asked for reduced motion.
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const measure = () => {
    const el = scrollRef.current;
    const first = el?.children[0] as HTMLElement | undefined;
    const lastOriginal = el?.children[brands.length - 1] as HTMLElement | undefined;
    if (!el || !first || !lastOriginal) return;
    // Width of one copy of the row, so the hidden second copy never counts as "overflow".
    const rowWidth = lastOriginal.offsetLeft + lastOriginal.offsetWidth - first.offsetLeft;
    const overflows = rowWidth > el.clientWidth + 1;
    setOverflowing(overflows);
    setLoop(overflows && !reduceMotion);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measure reads the latest props/state each call
  }, [brands.length, reduceMotion]);

  // The drift itself: one requestAnimationFrame loop that nudges scrollLeft, and wraps back by
  // exactly one copy's width so the jump is invisible.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !loop) return;

    const io = new IntersectionObserver(([entry]) => {
      visibleRef.current = entry.isIntersecting;
    });
    io.observe(el);

    let copyWidth = 0;
    const readCopyWidth = () => {
      const first = el.children[0] as HTMLElement | undefined;
      const copy = el.children[brands.length] as HTMLElement | undefined;
      copyWidth = first && copy ? copy.offsetLeft - first.offsetLeft : 0;
    };
    readCopyWidth();
    const ro = new ResizeObserver(readCopyWidth);
    ro.observe(el);

    let position = el.scrollLeft;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const seconds = Math.min(now - last, 50) / 1000;
      last = now;
      if (copyWidth > 0 && el.scrollLeft >= copyWidth) {
        el.scrollLeft -= copyWidth;
        position = el.scrollLeft;
      }
      const resting =
        hoveringRef.current || focusedRef.current || now < pausedUntilRef.current || !visibleRef.current;
      if (resting) {
        // Follow wherever a swipe or an arrow click left the row.
        position = el.scrollLeft;
      } else {
        position += DRIFT_PX_PER_SECOND * seconds;
        el.scrollLeft = position;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
    };
  }, [loop, brands.length]);

  const scroll = (direction: 1 | -1) => {
    pauseForAWhile();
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
      {/* No `scroll-smooth` here: it would turn every frame of the drift into its own animation. */}
      <div
        ref={scrollRef}
        onScroll={measure}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") hoveringRef.current = true;
        }}
        onPointerLeave={() => {
          hoveringRef.current = false;
        }}
        onPointerDown={pauseForAWhile}
        onTouchStart={pauseForAWhile}
        onWheel={pauseForAWhile}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onBlur={() => {
          focusedRef.current = false;
        }}
        className="scroll-fade-x flex gap-3 overflow-x-auto p-1 pb-3 sm:gap-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {brands.map((brand, i) => (
          <BrandTile key={brand.id} brand={brand} storeSlug={storeSlug} index={i} />
        ))}
        {loop &&
          brands.map((brand, i) => (
            <BrandTile key={`${brand.id}-copy`} brand={brand} storeSlug={storeSlug} index={i} duplicate />
          ))}
      </div>
    </div>
  );
}

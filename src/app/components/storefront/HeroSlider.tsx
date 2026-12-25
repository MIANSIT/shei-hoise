"use client";

import { storeLink } from "@/lib/utils/storePath";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { preload } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { HeroButtonPosition, HeroSlide } from "@/lib/types/heroSlide";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

interface HeroSliderProps {
  slides: HeroSlide[];
  /** Used as the image alt when a slide has no headline of its own. */
  storeName: string;
  /** Lets owner-typed button links stay on the store's own domain (storeLink). */
  storeSlug: string;
}

const AUTOPLAY_MS = 5000;

// Flex alignment of the button inside the slide: items-* is vertical, justify-* horizontal.
const POSITION_CLASSES: Record<HeroButtonPosition, string> = {
  "top-left": "items-start justify-start",
  "top-center": "items-start justify-center",
  "top-right": "items-start justify-end",
  "middle-left": "items-center justify-start",
  "middle-center": "items-center justify-center",
  "middle-right": "items-center justify-end",
  "bottom-left": "items-end justify-start",
  "bottom-center": "items-end justify-center",
  "bottom-right": "items-end justify-end",
};

// Same alignments, scoped to sm and up. Literal strings so Tailwind can see them.
const SM_POSITION_CLASSES: Record<HeroButtonPosition, string> = {
  "top-left": "sm:items-start sm:justify-start",
  "top-center": "sm:items-start sm:justify-center",
  "top-right": "sm:items-start sm:justify-end",
  "middle-left": "sm:items-center sm:justify-start",
  "middle-center": "sm:items-center sm:justify-center",
  "middle-right": "sm:items-center sm:justify-end",
  "bottom-left": "sm:items-end sm:justify-start",
  "bottom-center": "sm:items-end sm:justify-center",
  "bottom-right": "sm:items-end sm:justify-end",
};

function HeroButton({ slide, storeSlug, className = "" }: { slide: HeroSlide; storeSlug: string; className?: string }) {
  const newTab = slide.button_new_tab;
  return (
    <Link
      href={slide.button_link ? storeLink(storeSlug, slide.button_link) : "#"}
      {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`${className} inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-6 sm:py-3 rounded-full font-bold text-xs sm:text-sm bg-primary text-primary-foreground shadow-lg hover:bg-primary-hover active:scale-95 transition-all duration-200`}
    >
      {slide.button_text}
    </Link>
  );
}

/**
 * Countdown pill at the top of a banner. Only mounted for the slide on screen,
 * so one timer ticks at a time. Renders nothing until the client has mounted
 * (server and first client render must match) and again once the time is up.
 */
function HeroCountdown({ endsAt }: { endsAt: string }) {
  const t = useTranslation();
  const n = useLocalNum();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (now === null) return null;
  const diff = new Date(endsAt).getTime() - now;
  if (Number.isNaN(diff) || diff <= 0) return null;

  const pad = (v: number) => n(String(v).padStart(2, "0"));
  const DAY_MS = 1000 * 60 * 60 * 24;
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);

  const units = [
    ...(days > 0 ? [{ value: n(days), label: t.home.daysLabel }] : []),
    { value: pad(hours), label: t.home.hoursLabel },
    { value: pad(minutes), label: t.home.minutesLabel },
    { value: pad(seconds), label: t.home.secondsLabel },
  ];

  return (
    <div
      role="timer"
      aria-label={t.home.endsIn}
      // Fixed light card (not theme-coloured) so it reads over any banner in light or dark mode.
      className="absolute z-2 top-2 sm:top-4 left-1/2 -translate-x-1/2 pointer-events-none flex items-center gap-2 sm:gap-4 rounded-2xl bg-white/95 text-stone-900 shadow-lg ring-1 ring-black/5 px-3 py-1.5 sm:px-6 sm:py-3 whitespace-nowrap"
    >
      <span className="text-[10px] sm:text-sm font-extrabold uppercase tracking-wide leading-tight max-w-14 sm:max-w-none whitespace-normal sm:whitespace-nowrap">
        {t.home.endsIn}
      </span>
      <div className="flex items-start gap-1.5 sm:gap-3">
        {units.map((unit, idx) => (
          <div key={idx} className="flex flex-col items-center min-w-7 sm:min-w-11">
            <span className="font-mono tabular-nums text-lg sm:text-3xl font-black leading-none text-primary">
              {unit.value}
            </span>
            <span className="mt-0.5 text-[8px] sm:text-[10px] font-bold uppercase tracking-wider text-stone-500">
              {unit.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Same breakpoint as Tailwind's `sm` (40rem), which the slider layout uses.
const PHONE_MEDIA = "(width < 40rem)";
const DESKTOP_MEDIA = "(width >= 40rem)";

interface ArtDirectedSlideImageProps {
  mobileSrc: string;
  desktopSrc: string;
  alt: string;
  /** The first slide is the LCP image: fetched eagerly at high priority. */
  isFirst: boolean;
  onRatio: (ratio: number) => void;
}

/**
 * One <picture> that serves the phone image below `sm` and the normal image
 * above it. Two separate <Image>s hidden with CSS would download both on every
 * device, and the hidden one would compete with the LCP image for bandwidth.
 */
function ArtDirectedSlideImage({ mobileSrc, desktopSrc, alt, isFirst, onRatio }: ArtDirectedSlideImageProps) {
  const common = { alt, fill: true, sizes: "100vw" } as const;
  const { props: mobile } = getImageProps({ ...common, src: mobileSrc });
  const { props: desktop } = getImageProps({
    ...common,
    src: desktopSrc,
    fetchPriority: isFirst ? "high" : "low",
    loading: isFirst ? "eager" : "lazy",
  });
  // srcSet is undefined when image optimisation is off (local dev).
  const mobileSrcSet = mobile.srcSet ?? mobile.src;
  const desktopSrcSet = desktop.srcSet ?? desktop.src;

  if (isFirst) {
    // Preload in <head> like <Image priority> does, but scoped by media query
    // so each device fetches only the image it will show.
    preload(mobile.src, { as: "image", imageSrcSet: mobileSrcSet, imageSizes: "100vw", media: PHONE_MEDIA, fetchPriority: "high" });
    preload(desktop.src, { as: "image", imageSrcSet: desktopSrcSet, imageSizes: "100vw", media: DESKTOP_MEDIA, fetchPriority: "high" });
  }

  const measure = (img: HTMLImageElement) => {
    if (img.naturalWidth && img.naturalHeight) onRatio(img.naturalWidth / img.naturalHeight);
  };

  return (
    <picture>
      <source media={PHONE_MEDIA} srcSet={mobileSrcSet} sizes="100vw" />
      {/* Props come from getImageProps, so this is still served through the optimiser. */}
      <img
        {...desktop}
        alt={alt}
        className="object-cover object-center"
        // The image can finish loading before hydration attaches onLoad.
        ref={(img) => {
          if (img?.complete) measure(img);
        }}
        onLoad={(e) => measure(e.currentTarget)}
      />
    </picture>
  );
}

/** Admin-managed marketing carousel. Callers must only pass slides that already have an image_url — a slide with no image is never valid to render. */
export function HeroSlider({ slides, storeName, storeSlug }: HeroSliderProps) {
  const [current, setCurrent] = useState(0);
  // Natural width/height per slide so phones can show the whole image instead of a cropped 16:5 strip.
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const resetAutoplay = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (slides.length > 1) {
      timerRef.current = setInterval(() => {
        setCurrent((c) => (c + 1) % slides.length);
      }, AUTOPLAY_MS);
    }
  };

  useEffect(() => {
    resetAutoplay();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.length]);

  // Ratio of whichever image is actually showing. Only the phone layout reads it,
  // and a phone shows the mobile image when the slide has one.
  const recordRatio = (id: string, ratio: number) =>
    setRatios((r) => (r[id] === ratio ? r : { ...r, [id]: ratio }));

  if (slides.length === 0) return null;

  const goTo = (index: number) => {
    setCurrent(index);
    resetAutoplay();
  };
  const move = (dir: 1 | -1) => goTo((current + dir + slides.length) % slides.length);

  return (
    <section
      // Phones: the shape of the image shown there (the slide's own phone image if it has one, else the normal image).
      style={{ "--hero-ratio": ratios[slides[current].id] ?? 16 / 5 } as CSSProperties}
      className="relative w-full aspect-(--hero-ratio) sm:aspect-16/5 sm:min-h-64 overflow-hidden bg-muted"
    >
      {slides.map((slide, i) => {
        const hasButton = Boolean(slide.button_text && slide.button_link);
        const desktopPos = slide.button_position;
        // Phones fall back to the desktop position when no mobile one is set.
        const mobilePos = slide.button_position_mobile ?? slide.button_position;
        // The under-the-text button shows on any screen size that has no positioned button.
        const inlineClass = `mt-6 pointer-events-auto ${mobilePos ? "max-sm:hidden" : ""} ${desktopPos ? "sm:hidden" : ""}`;
        return (
        <div
          key={slide.id}
          className={`absolute inset-0 transition-opacity duration-700 ${i === current ? "opacity-100 z-1" : "opacity-0 pointer-events-none"}`}
        >
          {slide.mobile_image_url ? (
            // A taller image made for phones; the normal image is then shown from tablet size up.
            <ArtDirectedSlideImage
              mobileSrc={slide.mobile_image_url}
              desktopSrc={slide.image_url}
              alt={slide.headline || `${storeName} – featured offer ${i + 1}`}
              isFirst={i === 0}
              onRatio={(ratio) => recordRatio(slide.id, ratio)}
            />
          ) : (
            <Image
              src={slide.image_url}
              alt={slide.headline || `${storeName} – featured offer ${i + 1}`}
              fill
              // Slide 1 is the page's LCP image; the rest sit hidden behind it,
              // so they must not compete with it for bandwidth.
              priority={i === 0}
              fetchPriority={i === 0 ? "high" : "low"}
              className="object-cover object-center"
              sizes="100vw"
              onLoad={(e) => {
                const { naturalWidth, naturalHeight } = e.currentTarget;
                if (naturalWidth && naturalHeight) recordRatio(slide.id, naturalWidth / naturalHeight);
              }}
            />
          )}
          {/* The whole banner is a link whenever one is set — with or without a visible button. Only the slide on screen gets it. */}
          {i === current && slide.button_link && (
            <Link
              href={storeLink(storeSlug, slide.button_link)}
              {...(slide.button_new_tab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              aria-label={slide.headline || slide.button_text || `${storeName} – featured offer ${i + 1}`}
              className="absolute inset-0 z-1"
            />
          )}
          {i === current && slide.ends_at && <HeroCountdown endsAt={slide.ends_at} />}
          {(slide.headline || slide.subtext) && (
            <div className="absolute inset-0 bg-linear-to-r from-black/65 via-black/30 to-black/5" />
          )}

          {(slide.headline || slide.subtext || (hasButton && !(mobilePos && desktopPos))) && (
            <div className="relative z-2 h-full flex items-center pointer-events-none">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
                <div className="max-w-lg text-white">
                  {slide.headline && (
                    <p className="text-2xl sm:text-4xl font-black leading-tight drop-shadow-md">{slide.headline}</p>
                  )}
                  {slide.subtext && (
                    <p className="mt-3 text-sm sm:text-base text-white/85 drop-shadow-sm">{slide.subtext}</p>
                  )}
                  {hasButton && !(mobilePos && desktopPos) && <HeroButton slide={slide} storeSlug={storeSlug} className={inlineClass} />}
                </div>
              </div>
            </div>
          )}

          {hasButton && (mobilePos || desktopPos) && (
            <div
              className={`absolute inset-0 z-2 pointer-events-none flex px-12 sm:px-8 py-6 sm:py-12 ${
                mobilePos ? POSITION_CLASSES[mobilePos] : "max-sm:hidden"
              } ${desktopPos ? SM_POSITION_CLASSES[desktopPos] : "sm:hidden"}`}
            >
              <HeroButton slide={slide} storeSlug={storeSlug} className="pointer-events-auto" />
            </div>
          )}
        </div>
        );
      })}

      {slides.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => move(-1)}
            className="absolute z-3 top-1/2 left-2 sm:left-4 -translate-y-1/2 w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-white/15 border border-white/30 backdrop-blur-sm text-white flex items-center justify-center hover:bg-white/25 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => move(1)}
            className="absolute z-3 top-1/2 right-2 sm:right-4 -translate-y-1/2 w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-white/15 border border-white/30 backdrop-blur-sm text-white flex items-center justify-center hover:bg-white/25 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className="absolute z-3 bottom-2 sm:bottom-5 left-1/2 -translate-x-1/2 flex gap-2">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={() => goTo(i)}
                className={`h-2 rounded-full transition-all ${i === current ? "w-6 bg-white" : "w-2 bg-white/40"}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

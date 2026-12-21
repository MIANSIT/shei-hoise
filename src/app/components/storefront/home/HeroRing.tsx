"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import { getProductImageUrl, getUnitPricing } from "./homeProduct";

interface HeroRingProps {
  /** 3 to 6 products that have a picture; the ring spaces them evenly. */
  products: Product[];
  storeSlug: string;
  currency: ReactNode;
  /** Called with the index of the product now facing the shopper. */
  onFrontChange: (index: number) => void;
  ariaLabel: string;
}

/** Degrees the ring turns per pixel dragged. */
const DRAG_DEG_PER_PX = 0.35;
/** Idle turning speed, in degrees per frame. */
const IDLE_SPIN = 0.16;
/** Drag distance under which a release counts as a tap on the product. */
const TAP_SLOP_PX = 6;

/**
 * A ring of product pictures that turns by itself and can be dragged. It works
 * with ordinary product photos (no 3D files). The turning loop writes straight
 * to the elements' styles, so React never re-renders per frame, and it stops
 * while the ring is off screen or the tab is hidden. With reduced motion it
 * only moves when dragged.
 */
export function HeroRing({ products, storeSlug, currency, onFrontChange, ariaLabel }: HeroRingProps) {
  const n = useLocalNum();
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const drag = useRef({ active: false, lastX: 0, dist: 0, lastMove: 0 });
  const onFrontRef = useRef(onFrontChange);
  onFrontRef.current = onFrontChange;
  const count = products.length;

  // One physics object for the loop; kept out of React state on purpose.
  const motion = useRef({ ang: 0, vel: 0 });

  useEffect(() => {
    const stage = stageRef.current;
    const ring = ringRef.current;
    if (!stage || !ring || count === 0) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = 360 / count;
    let raf = 0;
    let front = -1;
    let onScreen = true;

    const frame = () => {
      const m = motion.current;
      if (!drag.current.active) {
        if (Math.abs(m.vel) > 0.05) {
          m.ang += m.vel;
          m.vel *= 0.94;
        } else if (!reduced && performance.now() - drag.current.lastMove > 2500) {
          m.ang -= IDLE_SPIN;
        }
      }
      ring.style.transform = `translateZ(calc(var(--ring-r) * -1)) rotateY(${m.ang}deg)`;

      let best = 0;
      let bestCos = -2;
      for (let k = 0; k < count; k++) {
        const a = (((k * step + m.ang) % 360) + 360) % 360;
        const c = Math.cos((a * Math.PI) / 180);
        const el = itemRefs.current[k];
        if (el) el.style.opacity = (0.3 + 0.7 * ((c + 1) / 2)).toFixed(2);
        if (c > bestCos) {
          bestCos = c;
          best = k;
        }
      }
      if (best !== front) {
        front = best;
        onFrontRef.current(best);
      }
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) start();
      else stop();
    });
    io.observe(stage);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    start();

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [count]);

  return (
    <div
      ref={stageRef}
      role="group"
      aria-label={ariaLabel}
      className="relative h-62.5 sm:h-95 touch-pan-y cursor-grab active:cursor-grabbing select-none [perspective:1100px] [--ring-r:150px] sm:[--ring-r:240px]"
      onPointerDown={(e) => {
        drag.current = { active: true, lastX: e.clientX, dist: 0, lastMove: performance.now() };
        motion.current.vel = 0;
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d.active) return;
        const dx = e.clientX - d.lastX;
        d.lastX = e.clientX;
        d.dist += Math.abs(dx);
        d.lastMove = performance.now();
        motion.current.ang += dx * DRAG_DEG_PER_PX;
        motion.current.vel = dx * DRAG_DEG_PER_PX;
      }}
      onPointerUp={() => {
        drag.current.active = false;
      }}
      onPointerLeave={() => {
        drag.current.active = false;
      }}
      onPointerCancel={() => {
        drag.current.active = false;
      }}
      onClickCapture={(e) => {
        // A drag that ends over a product must not open it.
        if (drag.current.dist > TAP_SLOP_PX) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[78%] h-12 w-60 -ml-30 sm:w-85 sm:-ml-42.5 rounded-[50%] bg-[radial-gradient(closest-side,rgba(0,0,0,0.18),transparent)]"
      />
      <div
        ref={ringRef}
        className="absolute left-1/2 top-[48%] [transform-style:preserve-3d] [transform:translateZ(calc(var(--ring-r)*-1))]"
      >
        {products.map((product, k) => {
          const url = getProductImageUrl(product);
          const { price } = getUnitPricing(product);
          return (
            <Link
              key={product.id}
              ref={(el) => {
                itemRefs.current[k] = el;
              }}
              href={`/${storeSlug}/product/${product.slug}`}
              prefetch={false}
              draggable={false}
              aria-label={product.name}
              className="absolute -mt-18 -ml-14 h-36 w-28 sm:-mt-24 sm:-ml-19 sm:h-48 sm:w-38 overflow-hidden rounded-[18px] sm:rounded-[22px] border border-white bg-card shadow-[0_20px_40px_-18px_rgba(0,0,0,0.35)]"
              style={{ transform: `rotateY(${(k * 360) / count}deg) translateZ(var(--ring-r))` }}
            >
              {url ? (
                <Image
                  src={url}
                  alt=""
                  fill
                  sizes="(min-width: 640px) 152px, 112px"
                  draggable={false}
                  className="object-cover pointer-events-none"
                  {...(k === 0 ? { loading: "eager" as const, fetchPriority: "low" as const } : {})}
                />
              ) : (
                <ShoppingBag className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" aria-hidden />
              )}
              <span className="absolute bottom-1.5 inset-x-1.5 sm:bottom-2.5 sm:inset-x-2.5 rounded-lg bg-white/92 py-0.5 text-center text-[11.5px] sm:text-[13px] font-bold text-stone-900">
                {currency}
                {n(Number(price).toLocaleString("en-IN"))}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { Eye, ShoppingBag } from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { Product } from "@/lib/types/product";
import type { AddToCartHandler } from "./ProductCardPro";
import { fillNode, imageOf, isAvailable, needsProductPage, priceOf, productHref } from "./utils";

interface HeroRingProps {
  /** Products that have a photo (see imageOf); the caller filters them. */
  products: Product[];
  storeSlug: string;
  currency: ReactNode;
  onAdd: AddToCartHandler;
}

/** Degrees per frame of the idle spin. */
const IDLE_SPEED = 0.16;
/** Idle spin resumes this long after the last drag. */
const IDLE_AFTER_MS = 2500;

/**
 * A ring of product photos in 3D (CSS only, no 3D files). Drag to spin; it
 * coasts, then turns slowly by itself. The product at the front is shown
 * under the ring with its price and an add button; tapping a photo opens
 * the product. Frames write styles directly, so React does not re-render
 * while it turns, and the loop stops while the ring is off screen.
 */
export function HeroRing({ products, storeSlug, currency, onAdd }: HeroRingProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState(0);
  const motion = useRef({ ang: 0, vel: 0, dragging: false, lastX: 0, lastMove: 0, dragDist: 0, radius: 220, front: 0 });

  useEffect(() => {
    const stage = stageRef.current;
    const ring = ringRef.current;
    if (!stage || !ring) return;
    const items = Array.from(ring.children) as HTMLElement[];
    const count = items.length;
    const step = 360 / count;
    const s = motion.current;
    let raf = 0;
    let visible = false;

    const place = () => {
      const width = stage.clientWidth;
      const small = width < 420;
      s.radius = small ? Math.max(130, Math.min(180, width * 0.42)) : Math.max(180, Math.min(250, width * 0.42));
      items.forEach((el, k) => {
        el.style.transform = `rotateY(${k * step}deg) translateZ(${s.radius}px)`;
      });
    };

    const frame = () => {
      if (!s.dragging) {
        if (Math.abs(s.vel) > 0.05) {
          s.ang += s.vel;
          s.vel *= 0.94;
        } else if (!reduceMotion && performance.now() - s.lastMove > IDLE_AFTER_MS) {
          s.ang -= IDLE_SPEED;
        }
      }
      ring.style.transform = `translateZ(${-s.radius}px) rotateY(${s.ang}deg)`;
      let best = 0;
      let bestCos = -2;
      for (let k = 0; k < count; k++) {
        const a = (((k * step + s.ang) % 360) + 360) % 360;
        const c = Math.cos((a * Math.PI) / 180);
        items[k].style.opacity = (0.3 + 0.7 * ((c + 1) / 2)).toFixed(2);
        if (c > bestCos) {
          bestCos = c;
          best = k;
        }
      }
      if (best !== s.front) {
        s.front = best;
        setFront(best);
      }
      raf = visible ? requestAnimationFrame(frame) : 0;
    };

    const ro = new ResizeObserver(place);
    ro.observe(stage);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(stage);

    return () => {
      ro.disconnect();
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [products.length, reduceMotion]);

  const s = motion.current;
  const product = products[front] ?? products[0];
  const { price, original } = priceOf(product);
  const available = isAvailable(product);
  const href = productHref(storeSlug, product);
  const mustOpen = needsProductPage(product) || (product.variants?.length ?? 0) > 1;
  const money = (v: number) => `${n(Number(v).toLocaleString())}`;

  return (
    <div>
      <p className="text-center text-[13px] text-muted-foreground">← {t.storeLanding.dragHint} →</p>
      <div
        ref={stageRef}
        className="relative h-62.5 cursor-grab touch-pan-y select-none perspective-[1100px] active:cursor-grabbing sm:h-95"
        onPointerDown={(e) => {
          s.dragging = true;
          s.dragDist = 0;
          s.lastX = e.clientX;
          s.vel = 0;
        }}
        onPointerMove={(e) => {
          if (!s.dragging) return;
          const dx = e.clientX - s.lastX;
          s.lastX = e.clientX;
          s.dragDist += Math.abs(dx);
          s.ang += dx * 0.35;
          s.vel = dx * 0.35;
          s.lastMove = performance.now();
        }}
        onPointerUp={(e) => {
          if (!s.dragging) return;
          s.dragging = false;
          if (s.dragDist < 6) {
            const item = (e.target as HTMLElement).closest<HTMLElement>("[data-slug]");
            if (item?.dataset.slug) router.push(`${storeBase(storeSlug)}/product/${item.dataset.slug}`);
          }
        }}
        onPointerLeave={() => {
          s.dragging = false;
        }}
        onPointerCancel={() => {
          s.dragging = false;
        }}
      >
        <div
          aria-hidden
          className="absolute left-1/2 top-[82%] h-14 w-60 -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(0,0,0,0.18),transparent)] sm:top-[78%] sm:w-85"
        />
        <div ref={ringRef} className="absolute left-1/2 top-1/2 transform-3d sm:top-[46%]">
          {products.map((p, i) => {
            const pi = priceOf(p);
            return (
              <div
                key={p.id}
                data-slug={p.slug}
                className="absolute -ml-14 -mt-18 h-36 w-28 overflow-hidden rounded-[18px] border border-white bg-card shadow-[0_20px_40px_-18px_rgba(0,0,0,0.35)] sm:-ml-[75px] sm:-mt-[95px] sm:h-[190px] sm:w-[150px] sm:rounded-[22px]"
              >
                <Image
                  src={imageOf(p) ?? ""}
                  alt={p.name}
                  fill
                  draggable={false}
                  sizes="150px"
                  {...(i < 3 ? { loading: "eager" as const, fetchPriority: "low" as const } : { loading: "lazy" as const })}
                  className="pointer-events-none object-cover"
                />
                <span className="absolute inset-x-2 bottom-2 rounded-[10px] bg-white/92 py-0.5 text-center text-[11.5px] font-bold text-stone-900 sm:text-[13px]">
                  {currency}
                  {money(pi.price)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-sm text-center" aria-live="polite">
        <h2 className="line-clamp-2 text-[17px] font-bold leading-snug sm:text-lg">{product.name}</h2>
        <p className="mt-0.5 flex items-baseline justify-center gap-1.5 text-xl font-bold tabular-nums">
          {currency}
          {money(price)}
          {original > price && (
            <s className="text-[13px] font-normal text-muted-foreground">
              {currency}
              {money(original)}
            </s>
          )}
        </p>
        {original > price && (
          <p className="text-[13.5px] font-bold text-emerald-600 dark:text-emerald-400">
            {fillNode(t.storeLanding.youSave, { amount: <>{currency}{money(original - price)}</> })}
          </p>
        )}
        {mustOpen ? (
          <HoverPrefetchLink
            href={href}
            className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-primary-hover px-6 font-bold text-primary-foreground shadow-[0_8px_22px_-8px_var(--primary)] transition-transform active:scale-95 sm:w-auto"
          >
            <Eye className="h-4 w-4" />
            {t.card.viewOptions}
          </HoverPrefetchLink>
        ) : (
          <button
            type="button"
            disabled={!available}
            onClick={() => onAdd(product, product.variants?.[0] ?? null)}
            className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-primary-hover px-6 font-bold text-primary-foreground shadow-[0_8px_22px_-8px_var(--primary)] transition-transform active:scale-95 disabled:opacity-50 sm:w-auto"
          >
            <ShoppingBag className="h-4 w-4" />
            {available ? t.storeLanding.addToCart : t.home.outOfStock}
          </button>
        )}
      </div>
    </div>
  );
}

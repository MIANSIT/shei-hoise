"use client";

import { useEffect, useRef, useState } from "react";
import { m, useInView, useReducedMotion } from "framer-motion";
import { Package, ShoppingCart, Store, type LucideIcon } from "lucide-react";

export interface AboutStat {
  /** The authored figure, such as "9,300+". The count-up keeps its prefix and suffix. */
  value: string;
  label: string;
  caption: string;
}

interface AboutStatsProps {
  stats: readonly AboutStat[];
  railLabel: string;
  asOf: string;
}

const ICONS: readonly LucideIcon[] = [Store, ShoppingCart, Package];
const COUNT_MS = 1700;

interface CountUpProps {
  value: string;
  start: boolean;
  /** Milliseconds to wait before counting, so the three figures arrive one after another. */
  delay: number;
}

/**
 * Counts the number inside `value` up from zero once `start` turns true.
 * The full figure is the first thing rendered, so the text is in the page before the animation runs.
 */
function CountUp({ value, start, delay }: CountUpProps) {
  const reduced = useReducedMotion();
  const [text, setText] = useState(value);

  useEffect(() => {
    const match = value.match(/^([^\d]*)([\d,.]+)(.*)$/);
    if (!start || reduced || !match) return;

    const [, prefix, digits, suffix] = match;
    const target = Number(digits.replace(/,/g, ""));
    if (!Number.isFinite(target)) return;
    const grouped = digits.includes(",");

    let frame = 0;
    const timer = window.setTimeout(() => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - t0) / COUNT_MS);
        const eased = 1 - Math.pow(1 - progress, 4);
        const current = Math.round(target * eased);
        setText(`${prefix}${grouped ? current.toLocaleString("en-US") : current}${suffix}`);
        if (progress < 1) frame = requestAnimationFrame(tick);
        else setText(value);
      };
      frame = requestAnimationFrame(tick);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [start, reduced, value, delay]);

  return <span className="tabular-nums">{text}</span>;
}

/** The "numbers" card on the About page: it draws in on scroll, counts up, and glows under the cursor. */
export function AboutStats({ stats, railLabel, asOf }: AboutStatsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });

  // Written straight to CSS variables: no re-render on every mouse move.
  const handleMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--x", `${event.clientX - box.left}px`);
    event.currentTarget.style.setProperty("--y", `${event.clientY - box.top}px`);
  };

  return (
    <m.div
      ref={ref}
      onMouseMove={handleMove}
      initial={{ opacity: 0, y: 32 }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="group relative overflow-hidden rounded-3xl border border-border/70 bg-linear-to-b from-card to-muted/30 p-8 shadow-xl shadow-chart-2/5 md:p-12"
    >
      {/* Light that follows the cursor. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 bg-[radial-gradient(420px_circle_at_var(--x,50%)_var(--y,50%),rgba(16,185,129,0.14),transparent_65%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 h-48 w-2xl -translate-x-1/2 rounded-full bg-chart-2/10 blur-3xl" />

      <div className="relative mb-10 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        <span>{railLabel}</span>
        <span className="inline-flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-chart-2/60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-chart-2" />
          </span>
          {asOf}
        </span>
      </div>

      <div className="relative grid gap-12 md:grid-cols-3 md:gap-6">
        {/* The rail the three figures sit on. */}
        <div aria-hidden="true" className="pointer-events-none absolute top-6 right-[16.66%] left-[16.66%] hidden h-px bg-chart-2/20 md:block">
          <m.div
            className="h-full origin-left bg-linear-to-r from-chart-2 to-emerald-300"
            initial={{ scaleX: 0 }}
            animate={inView ? { scaleX: 1 } : undefined}
            transition={{ duration: 1.8, delay: 0.3, ease: "easeInOut" }}
          />
        </div>

        {stats.map((stat, index) => {
          const Icon = ICONS[index % ICONS.length];
          const delay = 0.35 + index * 0.45;
          return (
            <m.div
              key={stat.label}
              className="relative text-center"
              initial={{ opacity: 0, y: 20 }}
              animate={inView ? { opacity: 1, y: 0 } : undefined}
              transition={{ duration: 0.6, delay, ease: "easeOut" }}
            >
              <m.span
                className="relative mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-card text-chart-2 ring-1 ring-chart-2/30 shadow-lg shadow-chart-2/10"
                initial={{ scale: 0.6 }}
                animate={inView ? { scale: 1 } : undefined}
                transition={{ type: "spring", stiffness: 260, damping: 16, delay }}
              >
                <Icon className="h-5 w-5" />
              </m.span>
              <p className="bg-linear-to-b from-chart-2 to-emerald-700 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent md:text-6xl">
                <CountUp value={stat.value} start={inView} delay={Math.round(delay * 1000)} />
              </p>
              <p className="mt-2 text-lg font-semibold">{stat.label}</p>
              <p className="mx-auto mt-2 max-w-[28ch] text-sm leading-relaxed text-muted-foreground">{stat.caption}</p>
            </m.div>
          );
        })}
      </div>
    </m.div>
  );
}

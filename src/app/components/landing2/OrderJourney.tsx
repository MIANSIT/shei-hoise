"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Link2, MessageCircle, ShieldAlert, Truck } from "lucide-react";
import { useLanguageStore } from "@/lib/store/languageStore";
import { toLocalDigits } from "@/lib/i18n/numeral";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { HOME2_COPY, type Home2Copy } from "./home2Copy";
import styles from "./home2.module.css";

type JourneyCopy = Home2Copy["journey"];

/** One small mock screen per step: what the owner or customer sees there. */
function Mock({ step, copy, n }: { step: number; copy: JourneyCopy; n: (v: number | string) => string }) {
  let body: ReactNode;
  switch (step) {
    case 0:
      body = (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <MessageCircle className="h-4 w-4" style={{ color: "#0084ff" }} aria-hidden="true" />
            Messenger
          </div>
          <p className={styles.bubbleIn}>{copy.m1q}</p>
          <div className={styles.bubbleOut}>
            {copy.m1a}
            <div className={styles.linkCard}>sheihoise.com/nodi-fashion</div>
          </div>
        </div>
      );
      break;
    case 1:
      body = (
        <div>
          <div
            className="flex h-36 items-center justify-center rounded-xl text-4xl font-black"
            style={{ background: "#ecfdf5", color: "#059669" }}
          >
            <Link2 className="h-10 w-10" aria-hidden="true" />
          </div>
          <p className="mt-3 font-bold">{copy.m2product}</p>
          <p className="text-xl font-extrabold" style={{ color: "#059669" }}>
            ৳{n("1,450")}
          </p>
          <div className="mt-3 flex gap-2 text-sm">
            <span className={styles.fieldLabel}>{copy.m2size}</span>
            {["S", "M", "L", "XL"].map((s) => (
              <span
                key={s}
                className="rounded-md border px-2 py-0.5 font-semibold"
                style={s === "M" ? { background: "#10b981", color: "#fff", borderColor: "#10b981" } : undefined}
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      );
      break;
    case 2:
      body = (
        <div className="space-y-2.5">
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{copy.m3name}</span>
            Rina Akter
          </div>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{copy.m3phone}</span>
            {n("01711-XXXXXX")}
          </div>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{copy.m3address}</span>
            Mirpur 10, Dhaka
          </div>
          <div className={`${styles.field} flex items-center gap-2 font-semibold`}>
            <span className="h-3 w-3 rounded-full" style={{ background: "#10b981" }} />
            {copy.m3cod}
          </div>
          <div className={styles.greenBtn}>{copy.m3place}</div>
        </div>
      );
      break;
    case 3:
      body = (
        <div className="space-y-3">
          <p className="font-bold">{n("01811-XXXXXX")}</p>
          <div className="flex gap-2">
            <div className={`${styles.statBox} ${styles.statGood}`}>
              <p className="text-2xl font-extrabold">{n(1)}</p>
              <p className="text-xs font-semibold">{copy.m4delivered}</p>
            </div>
            <div className={`${styles.statBox} ${styles.statBad}`}>
              <p className="text-2xl font-extrabold">{n(4)}</p>
              <p className="text-xs font-semibold">{copy.m4returned}</p>
            </div>
          </div>
          <p className={`${styles.riskBad} flex items-center gap-2`}>
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            {copy.m4risk}
          </p>
          <p className={styles.held}>{copy.m4held}</p>
        </div>
      );
      break;
    case 4:
      body = (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className={styles.pathao}>P</span>
            <div>
              <p className="font-bold">{copy.m5booked}</p>
              <p className={`text-sm ${styles.muted}`}>
                {copy.m5id}: DL{n("261227")}XK
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: "#059669" }}>
            <Truck className="h-4 w-4" aria-hidden="true" />
            Mirpur 10, Dhaka
          </div>
        </div>
      );
      break;
    default:
      body = (
        <div>
          <p className="mb-2 flex items-center gap-2 font-bold" style={{ color: "#059669" }}>
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            {copy.m4delivered}
          </p>
          <div className={styles.profitRow}>
            <span>{copy.m6sale}</span>
            <span className="font-bold">৳{n("1,450")}</span>
          </div>
          <div className={styles.profitRow}>
            <span>{copy.m6cost}</span>
            <span className="font-bold">− ৳{n(800)}</span>
          </div>
          <div className={styles.profitRow}>
            <span>{copy.m6delivery}</span>
            <span className="font-bold">− ৳{n(120)}</span>
          </div>
          <div className={styles.profitTotal}>
            <span>{copy.m6profit}</span>
            <span>৳{n(530)}</span>
          </div>
        </div>
      );
  }
  // key re-runs the small entrance each time the step changes.
  return (
    <div key={step} className={styles.mock}>
      {body}
    </div>
  );
}

/**
 * Follows one order from a Messenger message to the profit on it. Each step
 * shows its own mock screen, and the step nearest the middle of the screen
 * lights up. Every step is readable without
 * scrolling animation: the highlight only adds emphasis.
 */
export function OrderJourney() {
  const lang = useLanguageStore((s) => s.lang);
  const copy = HOME2_COPY[lang].journey;
  const n = (v: number | string) => toLocalDigits(v, lang);
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);

  const steps = [
    { t: copy.s1t, b: copy.s1b },
    { t: copy.s2t, b: copy.s2b },
    { t: copy.s3t, b: copy.s3b },
    { t: copy.s4t, b: copy.s4b },
    { t: copy.s5t, b: copy.s5b },
    { t: copy.s6t, b: copy.s6b },
  ];

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      // A thin band across the middle of the screen decides the active step.
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <section className={`${styles.section} ${styles.journeySection}`}>
      <div className="relative mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <SectionEyebrow>{copy.eyebrow}</SectionEyebrow>
          <h2 className={styles.title}>{copy.title}</h2>
          <p className={styles.sub}>{copy.sub}</p>
        </div>

        <div className="mt-12">
          <ol className="relative space-y-4">
            <span aria-hidden="true" className={styles.rail}>
              <span
                className={styles.railFill}
                style={{ transform: `scaleY(${(active + 1) / steps.length})` }}
              />
            </span>
            {steps.map((s, i) => (
              <li
                key={s.t}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                data-step={i}
                className={`${styles.step} ${active === i ? styles.stepOn : ""}`}
              >
                <span className={styles.stepNum}>{n(i + 1)}</span>
                <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
                  <div>
                    <h3 className="text-lg font-bold lg:text-xl">{s.t}</h3>
                    <p className={`mt-1 ${styles.muted}`}>{s.b}</p>
                  </div>
                  <Mock step={i} copy={copy} n={n} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, MessageCircle, Package, ShoppingBag, Store, Truck } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { CONTACT_INFO } from "@/lib/store/contact";
import { buildWhatsAppUrl } from "@/lib/utils/whatsappLink";
import type { PublicPlan } from "@/lib/queries/subscription/getPublicPlans";
import { useHome3 } from "./useHome3";
import styles from "./home3.module.css";

export interface PlatformNumbers {
  shops: number;
  orders: number;
  products: number;
  delivered: number;
}

/** Live counts from the database; a figure that failed to load (0) is left out. */
export function Numbers3({ numbers }: { numbers: PlatformNumbers }) {
  const { copy, num } = useHome3();
  const c = copy.stores;
  // Large figures are floored to the hundred so they never claim more than is true.
  const shown = (n: number) => (n >= 1000 ? `${num(Math.floor(n / 100) * 100)}+` : num(n));
  const items = [
    { icon: Store, value: numbers.shops, label: c.shops },
    { icon: ShoppingBag, value: numbers.orders, label: c.orders },
    { icon: Package, value: numbers.products, label: c.products },
    { icon: Truck, value: numbers.delivered, label: c.delivered },
  ].filter((item) => item.value > 0);
  if (items.length === 0) return null;
  return (
    <section className={`${styles.sec} ${styles.cream2}`}>
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h2 className={`${styles.display} ${styles.h2}`}>{c.title}</h2>
          <p className={styles.lead}>{c.sub}</p>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {items.map(({ icon: Icon, value, label }) => (
            <div key={label} className={styles.numCard}>
              <span className={styles.numIcon}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className={`${styles.display} ${styles.numValue}`}>{shown(value)}</p>
              <p className={styles.numLabel}>{label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

type Pick = "free" | "gold" | "pro" | "enterprise";

/** A counter needs POS (Enterprise), staff need Pro, steady orders need Gold. */
function recommend(orders: number, staff: boolean, counter: boolean): Pick {
  if (counter) return "enterprise";
  if (staff) return "pro";
  if (orders >= 1) return "gold";
  return "free";
}

/** Three questions that name the plan that fits. */
export function Finder3({ plans }: { plans: readonly PublicPlan[] }) {
  const { copy, num } = useHome3();
  const c = copy.finder;
  const t = useTranslation();
  // The first answer of each question is picked from the start, so a plan shows at once.
  const [orders, setOrders] = useState(0);
  const [staff, setStaff] = useState(false);
  const [counter, setCounter] = useState(false);

  const pick = recommend(orders, staff, counter);
  const plan = plans.find((p) => p.name.trim().toLowerCase() === pick);
  const why: Record<Pick, string> = { free: c.whyFree, gold: c.whyGold, pro: c.whyPro, enterprise: c.whyEnterprise };
  const startHref = pick === "free" || !plan ? "/onboarding" : `/onboarding?plan=${plan.id}&cycle=monthly`;

  const questions: { q: string; options: string[]; value: number; set: (i: number) => void }[] = [
    { q: c.q1, options: [c.q1a, c.q1b, c.q1c], value: orders, set: setOrders },
    { q: c.q2, options: [c.q2a, c.q2b], value: Number(staff), set: (i) => setStaff(i === 1) },
    { q: c.q3, options: [c.q3a, c.q3b], value: Number(counter), set: (i) => setCounter(i === 1) },
  ];

  return (
    <section className={styles.sec}>
      <div className={`${styles.inner} max-w-3xl`}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h2 className={`${styles.display} ${styles.h2}`}>{c.title}</h2>
        </div>
        <div className={`${styles.panel} mt-8 space-y-6`}>
          {questions.map(({ q, options, value, set }, qi) => (
            <fieldset key={q}>
              <legend className="mb-3 font-extrabold">
                {num(qi + 1)}. {q}
              </legend>
              <div className="flex flex-wrap gap-2">
                {options.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={value === i}
                    onClick={() => set(i)}
                    className={`${styles.qBtn} ${value === i ? styles.qOn : ""}`}
                  >
                    {value === i ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : null}
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
            <div key={pick} className={styles.answer} aria-live="polite">
              <p className="text-sm font-bold" style={{ color: "#b7c6d3" }}>{c.result}</p>
              <p className={`${styles.display} ${styles.answerName}`}>{plan?.name ?? pick}</p>
              <p className="mt-2 leading-relaxed" style={{ color: "#dbe6ee" }}>{why[pick]}</p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                {pick === "enterprise" ? (
                  <a
                    href={buildWhatsAppUrl({ phone: CONTACT_INFO.phone, greeting: t.plans.enterpriseGreeting })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styles.btn} ${styles.btnEm}`}
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    {c.talk}
                  </a>
                ) : (
                  <Link href={startHref} className={`${styles.btn} ${styles.btnEm}`}>
                    {c.start}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
                <a href="#pricing" className="text-center font-bold underline underline-offset-4" style={{ color: "#f7c548" }}>
                  {c.all}
                </a>
              </div>
            </div>
        </div>
      </div>
    </section>
  );
}

/** Closing navy band: start free, or talk on WhatsApp. */
export function Cta3() {
  const { copy } = useHome3();
  const c = copy.cta;
  return (
    <section className={`${styles.sec} ${styles.navy}`}>
      <div className={styles.navyGlow} aria-hidden="true" />
      <div className={`${styles.inner} text-center`}>
        <h2 className={`${styles.display} ${styles.ctaTitle}`}>
          <span className={styles.heroGrad}>{c.title}</span>
        </h2>
        <p className={`${styles.lead} mx-auto max-w-xl`}>{c.sub}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/onboarding" className={`${styles.btn} ${styles.btnEm}`}>
            {c.primary}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
          <a
            href={buildWhatsAppUrl({ phone: CONTACT_INFO.phone, greeting: c.greeting })}
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.btn} ${styles.btnLine}`}
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            {c.whatsapp}
          </a>
        </div>
        <p className={styles.fine}>{c.fine}</p>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircle } from "lucide-react";
import { useLanguageStore } from "@/lib/store/languageStore";
import { useTranslation } from "@/lib/hook/useTranslation";
import { toLocalDigits } from "@/lib/i18n/numeral";
import { CONTACT_INFO } from "@/lib/store/contact";
import { buildWhatsAppUrl } from "@/lib/utils/whatsappLink";
import type { PublicPlan } from "@/lib/queries/subscription/getPublicPlans";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { HOME2_COPY } from "./home2Copy";
import styles from "./home2.module.css";

type Pick = "free" | "gold" | "pro" | "enterprise";

interface PlanFinderProps {
  plans: readonly PublicPlan[];
}

/**
 * The plan that fits: a shop counter needs POS (Enterprise only), staff
 * logins need Pro, steady orders need Gold's profit and courier tools, and
 * a new shop starts on Free.
 */
function recommend(orders: number, staff: boolean, counter: boolean): Pick {
  if (counter) return "enterprise";
  if (staff) return "pro";
  if (orders >= 1) return "gold";
  return "free";
}

/** Three questions that point a visitor at the plan that fits their shop. */
export function PlanFinder({ plans }: PlanFinderProps) {
  const lang = useLanguageStore((s) => s.lang);
  const copy = HOME2_COPY[lang].finder;
  const t = useTranslation();
  const [orders, setOrders] = useState<number | null>(null);
  const [staff, setStaff] = useState<boolean | null>(null);
  const [counter, setCounter] = useState<boolean | null>(null);

  const done = orders !== null && staff !== null && counter !== null;
  const pick = done ? recommend(orders, staff, counter) : null;
  const plan = pick ? plans.find((p) => p.name.trim().toLowerCase() === pick) : undefined;

  const why: Record<Pick, string> = {
    free: copy.whyFree,
    gold: copy.whyGold,
    pro: copy.whyPro,
    enterprise: copy.whyEnterprise,
  };

  const questions: { q: string; options: string[]; value: number | null; set: (i: number) => void }[] = [
    { q: copy.q1, options: [copy.q1a, copy.q1b, copy.q1c], value: orders, set: setOrders },
    { q: copy.q2, options: [copy.q2a, copy.q2b], value: staff === null ? null : Number(staff), set: (i) => setStaff(i === 1) },
    { q: copy.q3, options: [copy.q3a, copy.q3b], value: counter === null ? null : Number(counter), set: (i) => setCounter(i === 1) },
  ];

  const startHref = pick === "free" || !plan ? "/onboarding" : `/onboarding?plan=${plan.id}&cycle=monthly`;

  return (
    <section className={`${styles.section} ${styles.finderSection}`}>
      <div className="relative mx-auto max-w-3xl px-4 py-16 md:px-8 md:py-24">
        <div className="text-center">
          <SectionEyebrow>{copy.eyebrow}</SectionEyebrow>
          <h2 className={styles.title}>{copy.title}</h2>
        </div>

        <div className={`mt-10 space-y-6 p-6 md:p-8 ${styles.card}`}>
          {questions.map(({ q, options, value, set }, qi) => (
            <fieldset key={q}>
              <legend className="mb-3 font-bold">
                {toLocalDigits(qi + 1, lang)}. {q}
              </legend>
              <div className="flex flex-wrap gap-2">
                {options.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={value === i}
                    onClick={() => set(i)}
                    className={`${styles.pill} ${value === i ? styles.pillOn : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}

          {pick ? (
            <div className={styles.answer} aria-live="polite">
              <p className="text-sm font-semibold">{copy.result}</p>
              <p className={styles.answerPlan}>{plan?.name ?? pick}</p>
              <p className="mt-2">{why[pick]}</p>
              <div className="mt-5 flex flex-wrap items-center gap-4">
                {pick === "enterprise" ? (
                  <a
                    href={buildWhatsAppUrl({ phone: CONTACT_INFO.phone, greeting: t.plans.enterpriseGreeting })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.answerBtn}
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    {copy.ctaTalk}
                  </a>
                ) : (
                  <Link href={startHref} className={styles.answerBtn}>
                    {copy.ctaStart}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
                <a href="#pricing" className={styles.answerLink}>
                  {copy.seeAll}
                </a>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

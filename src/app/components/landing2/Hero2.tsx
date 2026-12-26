"use client";

import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, Calculator, Code2, Package, Truck, Check } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLanguageStore } from "@/lib/store/languageStore";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { HOME2_COPY } from "./home2Copy";
import styles from "./home2.module.css";

/**
 * The /home2 opening: you sell on Facebook but cannot see where the profit
 * goes, and the website, stock software, accounting app and courier panel
 * shops usually pay for separately are all here in one login, starting free.
 */
export function Hero2() {
  const lang = useLanguageStore((s) => s.lang);
  const copy = HOME2_COPY[lang].hero;
  const router = useRouter();

  const bills: { label: string; icon: LucideIcon }[] = [
    { label: copy.bill1, icon: Code2 },
    { label: copy.bill2, icon: Package },
    { label: copy.bill3, icon: Calculator },
    { label: copy.bill4, icon: Truck },
  ];

  return (
    <section className={`${styles.section} ${styles.hero}`}>
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 md:px-8 md:pb-24 md:pt-20 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <SectionEyebrow>{copy.eyebrow}</SectionEyebrow>
          {/* The headline ships at full opacity in the server HTML (LCP). */}
          <h1 className={styles.heroTitle}>
            {copy.titleA}
            <span className={styles.heroAccent}>{copy.titleB}</span>
          </h1>
          <p className={`${styles.sub} max-w-xl text-lg`}>{copy.sub}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => router.push("/onboarding")} className={styles.btnPrimary}>
              {copy.primary}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <a href="#money-leak" className={styles.btnGhost}>
              {copy.secondary}
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          <p className={`mt-4 text-sm ${styles.muted}`}>{copy.fine}</p>
        </div>

        <div className={`${styles.card} ${styles.bills}`}>
          <p className={styles.billTitle}>{copy.billTitle}</p>
          {bills.map(({ label, icon: Icon }, i) => (
            <div key={label} className={styles.bill}>
              <span className={styles.billIcon}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              {label}
              <span
                aria-hidden="true"
                className={styles.strike}
                style={{ animationDelay: `${0.5 + i * 0.35}s` }}
              />
            </div>
          ))}
          <div className={styles.one}>
            <p className="text-sm font-semibold" style={{ color: "#a7f3d0" }}>{copy.oneTitle}</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <p className="flex items-center gap-2 text-lg font-bold">
                <Check className="h-5 w-5" aria-hidden="true" />
                {copy.oneBody}
              </p>
              <p className={styles.onePrice}>{copy.onePrice}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

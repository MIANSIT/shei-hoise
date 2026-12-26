"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { useLanguageStore } from "@/lib/store/languageStore";
import { toLocalDigits } from "@/lib/i18n/numeral";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { HOME2_COPY } from "./home2Copy";
import styles from "./home2.module.css";

type Status = "pending" | "delivered" | "returned";

interface DemoOrder {
  id: string;
  customer: string;
  item: { en: string; bn: string };
  price: number;
  cost: number;
  delivery: number;
}

/** Made-up orders; numbers chosen to look like a small clothing shop. */
const ORDERS: readonly DemoOrder[] = [
  { id: "#1042", customer: "Rina A.", item: { en: "Cotton three-piece", bn: "কটন থ্রি-পিস" }, price: 1450, cost: 800, delivery: 70 },
  { id: "#1043", customer: "Sadia K.", item: { en: "Silk saree", bn: "সিল্ক শাড়ি" }, price: 2650, cost: 1600, delivery: 130 },
  { id: "#1044", customer: "Tania R.", item: { en: "Printed kurti", bn: "প্রিন্টেড কুর্তি" }, price: 890, cost: 450, delivery: 70 },
  { id: "#1045", customer: "Mim H.", item: { en: "Hijab set", bn: "হিজাব সেট" }, price: 550, cost: 260, delivery: 130 },
];

const START: Record<string, Status> = { "#1042": "delivered", "#1043": "pending", "#1044": "pending", "#1045": "pending" };
const GROUPING = new Intl.NumberFormat("en-IN");

/**
 * A pretend order list: marking an order delivered or returned updates the
 * delivered sales, the real profit and the money lost to returns, so a
 * visitor feels the profit view without signing up.
 */
export function MiniDashboard() {
  const lang = useLanguageStore((s) => s.lang);
  const copy = HOME2_COPY[lang].demo;
  const [status, setStatus] = useState<Record<string, Status>>(START);
  const [flash, setFlash] = useState<string | null>(null);

  const taka = (v: number) => `${v < 0 ? "−" : ""}৳${toLocalDigits(GROUPING.format(Math.abs(v)), lang)}`;

  let revenue = 0;
  let profit = 0;
  let loss = 0;
  for (const o of ORDERS) {
    if (status[o.id] === "delivered") {
      revenue += o.price;
      profit += o.price - o.cost - o.delivery;
    } else if (status[o.id] === "returned") {
      // Delivery and return charge are both paid; the product comes back.
      loss += o.delivery * 2;
      profit -= o.delivery * 2;
    }
  }

  const mark = (id: string, next: Status) => {
    setStatus((s) => ({ ...s, [id]: next }));
    setFlash(id);
  };

  const badge: Record<Status, { cls: string; label: string }> = {
    pending: { cls: styles.badgePending, label: copy.pending },
    delivered: { cls: styles.badgeDone, label: copy.delivered },
    returned: { cls: styles.badgeBack, label: copy.returned },
  };

  return (
    <section className={`${styles.section} ${styles.demoSection}`}>
      <div className="relative mx-auto max-w-5xl px-4 py-16 md:px-8 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <SectionEyebrow>{copy.eyebrow}</SectionEyebrow>
          <h2 className={styles.title}>{copy.title}</h2>
          <p className={styles.sub}>{copy.sub}</p>
        </div>

        <div className={`mt-10 ${styles.window}`}>
          <div className={styles.windowBar}>
            <span className={styles.dotR} />
            <span className={styles.dotY} />
            <span className={styles.dotG} />
            <span className={`ml-3 text-xs font-semibold ${styles.muted}`}>Shei Hoise · Dashboard</span>
            <button
              type="button"
              onClick={() => setStatus(START)}
              className={`ml-auto inline-flex items-center gap-1.5 ${styles.smallBtn}`}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {copy.reset}
            </button>
          </div>

          <div className="grid gap-3 p-4 sm:grid-cols-3" aria-live="polite">
            <div className={styles.kpi}>
              <p className={`text-sm font-semibold ${styles.muted}`}>{copy.revenue}</p>
              <p className={styles.kpiValue}>{taka(revenue)}</p>
            </div>
            <div className={styles.kpi}>
              <p className={`text-sm font-semibold ${styles.muted}`}>{copy.profit}</p>
              <p className={`${styles.kpiValue} ${profit >= 0 ? styles.kpiGreen : styles.kpiRed}`}>{taka(profit)}</p>
            </div>
            <div className={styles.kpi}>
              <p className={`text-sm font-semibold ${styles.muted}`}>{copy.loss}</p>
              <p className={`${styles.kpiValue} ${styles.kpiRed}`}>{taka(-loss)}</p>
            </div>
          </div>

          <div>
            {ORDERS.map((o) => {
              const s = status[o.id];
              return (
                <div
                  key={`${o.id}-${flash === o.id ? s : ""}`}
                  className={`${styles.row} ${flash === o.id ? styles.rowFlash : ""}`}
                >
                  <div className="min-w-[9rem] flex-1">
                    <p className="font-bold">
                      {o.id} · {o.customer}
                    </p>
                    <p className={`text-sm ${styles.muted}`}>
                      {lang === "bn" ? o.item.bn : o.item.en} · {taka(o.price)}
                    </p>
                  </div>
                  <span className={`${styles.badge} ${badge[s].cls}`}>{badge[s].label}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => mark(o.id, "delivered")}
                      disabled={s === "delivered"}
                      className={`${styles.smallBtn} ${styles.smallBtnGreen} disabled:opacity-40`}
                    >
                      {copy.markDelivered}
                    </button>
                    <button
                      type="button"
                      onClick={() => mark(o.id, "returned")}
                      disabled={s === "returned"}
                      className={`${styles.smallBtn} disabled:opacity-40`}
                    >
                      {copy.markReturned}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <p className={`mt-4 text-center text-sm ${styles.muted}`}>{copy.note}</p>
      </div>
    </section>
  );
}

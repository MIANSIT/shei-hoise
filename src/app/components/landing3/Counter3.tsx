"use client";

import { useEffect, useRef, useState } from "react";
import { Printer, ReceiptText, ScanBarcode, Store } from "lucide-react";
import { useHome3 } from "./useHome3";
import styles from "./home3.module.css";

const LINES = [
  { en: "Three-piece × 1", bn: "থ্রি-পিস × ১", price: 1450 },
  { en: "Hijab set × 2", bn: "হিজাব সেট × ২", price: 1100 },
  { en: "Gift wrap", bn: "গিফট র‍্যাপ", price: 50 },
] as const;

/**
 * Navy section for shops with a counter. A receipt prints out of a printer
 * when the section scrolls into view, and again on "Print again".
 */
export function Counter3() {
  const { copy, lang, tk } = useHome3();
  const c = copy.counter;
  const printerRef = useRef<HTMLDivElement>(null);
  // 0 = not printed yet; each print bumps it, which restarts the animation.
  const [run, setRun] = useState(0);

  useEffect(() => {
    const el = printerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRun((r) => (r === 0 ? 1 : r));
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const total = LINES.reduce((s, l) => s + l.price, 0);
  const points = [
    { icon: Store, h: c.p1, b: c.p1b },
    { icon: ReceiptText, h: c.p2, b: c.p2b },
    { icon: ScanBarcode, h: c.p3, b: c.p3b },
  ];

  return (
    <section id="counter" className={`${styles.sec} ${styles.navy}`}>
      <div className={styles.navyGlow} aria-hidden="true" />
      <div className={`${styles.inner} grid items-center gap-12 lg:grid-cols-2`}>
        <div className="order-2 lg:order-1">
          <div ref={printerRef} className={styles.printer}>
            <div className={styles.printerTop}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-bold" style={{ color: "#cfe0ec" }}>
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  80mm
                </span>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: run ? "#12c98b" : "#f7c548" }} />
              </div>
              <span className={styles.printerSlot} />
            </div>
            <div className={styles.paperClip}>
              <div key={run} className={`${styles.receipt} ${run ? styles.printing : ""}`}>
                <p className="text-center text-sm font-extrabold">{copy.hero.phoneShop}</p>
                <p className="text-center text-[0.7rem]" style={{ color: "#6b7785" }}>
                  {c.invoice} #SH-1042
                </p>
                <div className={styles.rRule} />
                {LINES.map((l) => (
                  <p key={l.en} className={styles.rLine}>
                    <span>{l[lang]}</span>
                    <span>{tk(l.price)}</span>
                  </p>
                ))}
                <div className={styles.rRule} />
                <p className={`${styles.rLine} text-sm font-extrabold`}>
                  <span>{c.total}</span>
                  <span>{tk(total)}</span>
                </p>
                <p className={styles.rLine} style={{ color: "#087a4f" }}>
                  <span>{c.paid}</span>
                  <span>✓</span>
                </p>
                <div className={styles.rRule} />
                <p className="text-center text-[0.7rem]">{c.thanks}</p>
                <p className="mt-2 text-center font-mono text-[0.6rem] tracking-[0.3em]" aria-hidden="true">
                  ||| || ||| | |||| ||
                </p>
              </div>
            </div>
            <div className="flex justify-center">
              <button type="button" onClick={() => setRun((r) => r + 1)} className={`${styles.btn} ${styles.btnLine}`}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                {c.print}
              </button>
            </div>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h2 className={`${styles.display} ${styles.h2}`}>{c.title}</h2>
          <p className={`${styles.lead} ${styles.cMuted}`}>{c.sub}</p>
          <div className="mt-8 space-y-3">
            {points.map(({ icon: Icon, h, b }) => (
              <div key={h} className={styles.cPoint}>
                <span className={styles.cIcon}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-extrabold">{h}</p>
                  <p className={`mt-1 text-sm leading-relaxed ${styles.cMuted}`}>{b}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

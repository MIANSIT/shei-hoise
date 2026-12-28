"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, Bell, Boxes, Calculator, Check, CircleHelp, Code2, Crown, Inbox, Package, Ruler, Truck, Users, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useHome3 } from "./useHome3";
import styles from "./home3.module.css";

/** The four things a Facebook seller pays for today, each marked "not needed", flowing into one. */
export function Bills3() {
  const { copy } = useHome3();
  const c = copy.bills;
  const items: { icon: LucideIcon; label: string }[] = [
    { icon: Code2, label: c.b1 },
    { icon: Package, label: c.b2 },
    { icon: Calculator, label: c.b3 },
    { icon: Truck, label: c.b4 },
  ];
  return (
    <section className={`${styles.sec} ${styles.cream2} ${styles.billsSec}`}>
      <div className={`${styles.inner} text-center`}>
        <h2 className={`${styles.display} text-xl md:text-2xl`}>{c.title}</h2>
        <div className="mt-5 flex flex-col items-center gap-3 md:flex-row md:justify-center">
          <div className="grid w-full max-w-md grid-cols-2 gap-2 md:flex md:w-auto md:max-w-none">
            {items.map(({ icon: Icon, label }) => (
              <div key={label} className={styles.billTile}>
                <span className={styles.billIcon}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className={styles.billX}>
                    <X className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
                  </span>
                </span>
                <span className="min-w-0 text-left">
                  <span className="block text-[0.78rem] font-bold leading-tight">{label}</span>
                  <span className={styles.billNo}>{c.noNeed}</span>
                </span>
              </div>
            ))}
          </div>
          <span className={styles.billArrow} aria-hidden="true">
            <ArrowDown className="h-5 w-5 md:hidden" />
            <ArrowRight className="hidden h-5 w-5 md:block" />
          </span>
          <div className={styles.billOne}>
            <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="text-left">
              <span className="block text-base font-extrabold leading-tight">{c.brand}</span>
              <span className="block text-[0.8rem] font-semibold leading-tight" style={{ color: "#c9f4e1" }}>
                {c.one}
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---- Little pictures: the problem on the front, the fix on the back ---- */

function Ill({ children, tone }: { children: ReactNode; tone: "bad" | "good" }) {
  return (
    <div className={`${styles.ill} ${tone === "bad" ? styles.illBad : styles.illGood}`}>
      <div className={styles.illInner}>{children}</div>
    </div>
  );
}

function ProblemArt({ i, tk, num }: { i: number; tk: (n: number) => string; num: (n: number) => string }) {
  switch (i) {
    case 0:
      return (
        <Ill tone="bad">
          <div className={styles.notebook}>
            <span>{tk(1450)} + {tk(890)}</span>
            <span>− {tk(120)} …</span>
            <span className={styles.scribble} />
          </div>
          <span className={styles.bigQ}>?</span>
        </Ill>
      );
    case 1:
      return (
        <Ill tone="bad">
          <div className="flex flex-col gap-1">
            <span className={styles.chatB} style={{ width: "70%" }} />
            <span className={styles.chatB} style={{ width: "88%" }} />
            <span className={styles.chatB} style={{ width: "56%" }} />
          </div>
          <span className={styles.unread}>99+</span>
        </Ill>
      );
    case 2:
      return (
        <Ill tone="bad">
          <div className="w-full">
            <div className="flex justify-between text-[0.7rem] font-bold">
              <span>👗</span>
              <span style={{ color: "#b42318" }}>{num(0)}</span>
            </div>
            <div className={styles.barTrack}>
              <div className={styles.barFill} style={{ width: "3%", background: "#e5484d" }} />
            </div>
          </div>
          <span className={styles.sadTag}>!</span>
        </Ill>
      );
    case 3:
      return (
        <Ill tone="bad">
          <span className={styles.money}>{tk(18450)}</span>
          <span className={styles.neq}>≠</span>
          <span className={styles.money}>{tk(16200)}</span>
        </Ill>
      );
    case 4:
      return (
        <Ill tone="bad">
          {["S", "M", "L"].map((s) => (
            <span key={s} className={styles.sizeChip}>
              {s}
            </span>
          ))}
          <span className={styles.bigQ}>?</span>
        </Ill>
      );
    default:
      return (
        <Ill tone="bad">
          {[0, 1, 2].map((k) => (
            <span key={k} className={styles.faceless}>
              ?
            </span>
          ))}
        </Ill>
      );
  }
}

function FixArt({ i, tk, num }: { i: number; tk: (n: number) => string; num: (n: number) => string }) {
  switch (i) {
    case 0:
      return (
        <Ill tone="good">
          <div className={styles.bars}>
            {[40, 55, 48, 70, 90].map((h, k) => (
              <span key={k} style={{ height: `${h}%` }} />
            ))}
          </div>
          <span className={styles.goodNum}>+{tk(5230)}</span>
        </Ill>
      );
    case 1:
      return (
        <Ill tone="good">
          <div className="flex w-full flex-col gap-1">
            {[1, 2, 3].map((k) => (
              <span key={k} className={styles.listRow}>
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                <span className={styles.listLine} />
              </span>
            ))}
          </div>
        </Ill>
      );
    case 2:
      return (
        <Ill tone="good">
          <div className="w-full">
            <div className="flex justify-between text-[0.7rem] font-bold">
              <span>👗</span>
              <span>{num(3)}</span>
            </div>
            <div className={styles.barTrack}>
              <div className={styles.barFill} style={{ width: "30%", background: "#f7c548" }} />
            </div>
          </div>
          <span className={styles.bellTag}>
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </Ill>
      );
    case 3:
      return (
        <Ill tone="good">
          <span className={styles.money}>{tk(18450)}</span>
          <span className={styles.eq}>=</span>
          <span className={styles.money}>{tk(18450)}</span>
        </Ill>
      );
    case 4:
      return (
        <Ill tone="good">
          {[
            ["S", 4],
            ["M", 0],
            ["L", 2],
          ].map(([s, n]) => (
            <span key={s} className={`${styles.sizeChip} ${n === 0 ? styles.sizeOut : styles.sizeOk}`}>
              {s} <b>{num(n as number)}</b>
            </span>
          ))}
        </Ill>
      );
    default:
      return (
        <Ill tone="good">
          <div className="flex w-full flex-col gap-1">
            {[
              ["#f7c548", tk(24500)],
              ["#cbd5e1", tk(18200)],
              ["#e8b07a", tk(12900)],
            ].map(([color, amount], k) => (
              <span key={k} className={styles.listRow}>
                {k === 0 ? <Crown className="h-3 w-3" style={{ color: "#b45309" }} aria-hidden="true" /> : <span style={{ color: color }}>●</span>}
                <span className={styles.listLine} />
                <b className="text-[0.68rem]">{amount}</b>
              </span>
            ))}
          </div>
        </Ill>
      );
  }
}

const PROBLEM_ICONS: readonly LucideIcon[] = [CircleHelp, Inbox, Boxes, Truck, Ruler, Users];
/** How long each problem stays on screen while it plays by itself, in ms. */
const ROTATE_MS = 4200;

/**
 * Six everyday problems in one compact block: a list to pick from, and a
 * picture of "today" next to "with Shei Hoise" for the one picked. It moves
 * on by itself until the visitor taps a problem.
 */
export function Problems3() {
  const { copy, tk, num } = useHome3();
  const c = copy.problems;
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const problems = [c.p1, c.p2, c.p3, c.p4, c.p5, c.p6];
  const fixes = [c.s1, c.s2, c.s3, c.s4, c.s5, c.s6];

  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setActive((a) => (a + 1) % 6), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [auto, active]);

  // Phones: the list is a sideways row, so keep the picked problem in view
  // (scrolls the row only, never the page).
  useEffect(() => {
    const list = listRef.current;
    if (!list || list.scrollWidth <= list.clientWidth) return;
    const item = list.children[active] as HTMLElement | undefined;
    if (item) list.scrollTo({ left: item.offsetLeft - list.offsetLeft - 8, behavior: "smooth" });
  }, [active]);

  const pick = (i: number) => {
    setAuto(false);
    setActive(i);
  };

  return (
    <section id="problems" className={styles.sec}>
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h2 className={`${styles.display} ${styles.h2}`}>{c.title}</h2>
          <p className={styles.lead}>{c.sub}</p>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-[0.9fr_1.3fr] lg:items-stretch">
          <div ref={listRef} className={styles.probList} role="tablist">
            {problems.map((p, i) => {
              const Icon = PROBLEM_ICONS[i];
              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={active === i}
                  onClick={() => pick(i)}
                  className={`${styles.probItem} ${active === i ? styles.probItemOn : ""}`}
                >
                  <span className={styles.probItemIcon}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 text-left text-[0.88rem] font-bold leading-snug">{p}</span>
                  {active === i && auto ? <span key={active} className={styles.probTimer} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>

          <div className={styles.beforeAfter} role="tabpanel" aria-live="polite">
            <div key={`b${active}`} className={`${styles.baSide} ${styles.baBad}`}>
              <span className={styles.baTag}>
                <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                {c.now}
              </span>
              <ProblemArt i={active} tk={tk} num={num} />
              <p className={styles.baText}>{problems[active]}</p>
            </div>
            <span key={`a${active}`} className={styles.baArrow} aria-hidden="true">
              <ArrowDown className="h-5 w-5 sm:hidden" />
              <ArrowRight className="hidden h-5 w-5 sm:block" />
            </span>
            <div key={`g${active}`} className={`${styles.baSide} ${styles.baGood}`}>
              <span className={styles.baTag}>
                <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                {c.after}
              </span>
              <FixArt i={active} tk={tk} num={num} />
              <p className={styles.baText}>{fixes[active]}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

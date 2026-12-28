"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Boxes,
  Check,
  ClipboardList,
  MousePointer2,
  TrendingUp,
  Truck,
  Wand2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useHome3, fill } from "./useHome3";
import styles from "./home3.module.css";

type Piece = "orders" | "stock" | "courier" | "money" | "profit";

interface PieceDef {
  id: Piece;
  icon: LucideIcon;
  /** Where the chip floats around the phone on wider screens, and which way it flies in. */
  pos: CSSProperties;
  tx: string;
  ty: string;
}

const PIECES: readonly PieceDef[] = [
  { id: "orders", icon: ClipboardList, pos: { left: "0%", top: "6%" }, tx: "9rem", ty: "4rem" },
  { id: "stock", icon: Boxes, pos: { right: "0%", top: "20%" }, tx: "-9rem", ty: "2rem" },
  { id: "courier", icon: Truck, pos: { left: "0%", top: "45%" }, tx: "9rem", ty: "0rem" },
  { id: "money", icon: Banknote, pos: { right: "0%", top: "62%" }, tx: "-9rem", ty: "-2rem" },
  { id: "profit", icon: TrendingUp, pos: { left: "2%", top: "84%" }, tx: "9rem", ty: "-4rem" },
];

/** What each slot shows once its piece is inside, as a tiny live figure. */
const FIGURES: Record<Piece, { en: string; bn: string }> = {
  orders: { en: "12 new", bn: "১২টা নতুন" },
  stock: { en: "248 items", bn: "২৪৮টা পণ্য" },
  courier: { en: "9 booked", bn: "৯টা বুক" },
  money: { en: "৳18,450", bn: "৳১৮,৪৫০" },
  profit: { en: "+৳5,230", bn: "+৳৫,২৩০" },
};

/** Timing of the self-playing demo, in ms. */
const MOVE_MS = 700;
const PRESS_MS = 260;
const GAP_MS = 450;
/** How long the finished phone stays before it starts over. */
const HOLD_DONE_MS = 3800;
/** After the visitor stops tapping, the demo carries on by itself. */
const RESUME_MS = 6000;

interface Hero3Props {
  shops: number;
  orders: number;
}

/**
 * Navy hero. The scattered pieces of a Facebook shop (inbox, notebook, paper
 * slips) float around a phone. A cursor taps them one by one into the phone
 * by itself, until the visitor taps one; then it is theirs to play with.
 * The phone's last line asks what the real profit is, until it is all inside.
 */
export function Hero3({ shops, orders }: Hero3Props) {
  const { copy, lang, num } = useHome3();
  const c = copy.hero;
  const [inside, setInside] = useState<readonly Piece[]>([]);
  const [auto, setAuto] = useState(true);
  const [cursor, setCursor] = useState<{ x: number; y: number; press: boolean } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<Record<Piece, HTMLButtonElement | null>>({
    orders: null,
    stock: null,
    courier: null,
    money: null,
    profit: null,
  });
  const done = inside.length === PIECES.length;

  // The self-playing demo, one step per state change. It runs forever: when
  // everything is inside it waits, empties the phone and plays again. A tap
  // by the visitor pauses it; it carries on after a few quiet seconds.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));

    if (done) {
      later(() => {
        setCursor(null);
        setInside([]);
        setAuto(true);
      }, HOLD_DONE_MS);
    } else if (!auto) {
      later(() => setAuto(true), RESUME_MS);
    } else if (!reduced) {
      const next = PIECES.find((p) => !inside.includes(p.id));
      const chip = next ? chipRefs.current[next.id] : null;
      if (next && chip) {
        later(() => {
          const w = wrap.getBoundingClientRect();
          const r = chip.getBoundingClientRect();
          setCursor({ x: r.left - w.left + r.width * 0.55, y: r.top - w.top + r.height * 0.6, press: false });
        }, GAP_MS);
        later(() => setCursor((cur) => (cur ? { ...cur, press: true } : cur)), GAP_MS + MOVE_MS);
        later(() => {
          setCursor((cur) => (cur ? { ...cur, press: false } : cur));
          setInside((cur) => (cur.includes(next.id) ? cur : [...cur, next.id]));
        }, GAP_MS + MOVE_MS + PRESS_MS);
      }
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [auto, inside, done]);

  /** Any tap by the visitor ends the demo. */
  const takeOver = () => {
    setAuto(false);
    setCursor(null);
  };

  const chipLabel: Record<Piece, string> = {
    orders: c.chipOrders,
    stock: c.chipStock,
    courier: c.chipCourier,
    money: c.chipMoney,
    profit: c.chipProfit,
  };
  const slotLabel: Record<Piece, string> = {
    orders: c.slotOrders,
    stock: c.slotStock,
    courier: c.slotCourier,
    money: c.slotMoney,
    profit: c.slotProfit,
  };

  // Floor to the hundred so the figure never claims more than is true.
  const ordersShown = orders >= 100 ? `${num(Math.floor(orders / 100) * 100)}+` : num(orders);

  return (
    <section className={`${styles.sec} ${styles.navy} ${styles.hero}`}>
      <div className={styles.navyGlow} aria-hidden="true" />
      <div className={`${styles.inner} grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]`}>
        <div>
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h1 className={`${styles.display} ${styles.heroTitle}`}>
            <span className="block">{c.l1}</span>
            <span className="block">{c.l2}</span>
            <span className={styles.heroGrad}>
              {c.l3} {c.l4}
            </span>
          </h1>
          <p className={styles.heroSub}>{c.sub}</p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/onboarding" className={`${styles.btn} ${styles.btnEm}`}>
              {c.primary}
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <a href="#journey" className={`${styles.btn} ${styles.btnLine}`}>
              {c.secondary}
            </a>
          </div>
          <p className={styles.fine}>{c.fine}</p>

          <div className="mt-8 flex gap-3">
            {shops > 0 ? (
              <div className={styles.stat}>
                <p className={styles.statNum}>{num(shops)}</p>
                <p className={styles.statLabel}>{c.statShops}</p>
              </div>
            ) : null}
            {orders > 0 ? (
              <div className={styles.stat}>
                <p className={styles.statNum}>{ordersShown}</p>
                <p className={styles.statLabel}>{c.statOrders}</p>
              </div>
            ) : null}
            <div className={styles.stat}>
              <p className={styles.statNum}>{c.zero}</p>
              <p className={styles.statLabel}>{c.statStart}</p>
            </div>
          </div>
        </div>

        <div>
          <div ref={wrapRef} className={styles.stageWrap}>
            <div className={styles.stage}>
              <div className={styles.paper} aria-hidden="true" />
              <div className={styles.heroPhone}>
                <div className={styles.heroScreen}>
                  <div className="flex items-center justify-between px-1 pb-1">
                    <span className="text-[0.72rem] font-extrabold">{c.appName}</span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[0.6rem] font-bold"
                      style={{ background: "#0b2236", color: "#ffffff" }}
                    >
                      {c.today}
                    </span>
                  </div>
                  {PIECES.map(({ id, icon: Icon }) => {
                    const on = inside.includes(id);
                    return (
                      <div key={id} className={`${styles.slot} ${on ? styles.slotOn : ""}`}>
                        <span className={styles.slotIcon}>
                          {on ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-extrabold leading-tight">{slotLabel[id]}</span>
                          <span className="block leading-tight" style={{ color: on ? "#087a4f" : "#8a7d5c" }}>
                            {on ? c.inHere : c.notYet}
                          </span>
                        </span>
                        {on ? (
                          <span className="shrink-0 font-extrabold" style={{ color: "#087a4f" }}>
                            {FIGURES[id][lang]}
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                  {/* The question every Facebook seller lives with, answered once it is all in. */}
                  <div className={`${styles.profitBox} ${done ? styles.profitKnown : ""}`} aria-live="polite">
                    {done ? (
                      <>
                        <span className={styles.profitLabel}>{c.realProfit}</span>
                        <span className={styles.profitValue}>{FIGURES.profit[lang]}</span>
                      </>
                    ) : (
                      <>
                        <span className={styles.profitLabel}>{c.question}</span>
                        <span className={styles.profitQ} aria-hidden="true">?</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.chipLayer}>
              {PIECES.map(({ id, icon: Icon, pos, tx, ty }, i) => {
                const gone = inside.includes(id);
                return (
                  <button
                    key={id}
                    ref={(el) => {
                      chipRefs.current[id] = el;
                    }}
                    type="button"
                    onClick={() => {
                      takeOver();
                      setInside((cur) => (cur.includes(id) ? cur : [...cur, id]));
                    }}
                    disabled={gone}
                    aria-hidden={gone}
                    tabIndex={gone ? -1 : 0}
                    className={`${styles.chip} ${gone ? styles.chipGone : ""}`}
                    style={{ ...pos, animationDelay: `${i * 0.4}s`, "--tx": tx, "--ty": ty } as CSSProperties}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {chipLabel[id]}
                  </button>
                );
              })}
            </div>

            {cursor ? (
              <span
                className={`${styles.cursor} ${cursor.press ? styles.cursorPress : ""}`}
                style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
                aria-hidden="true"
              >
                <MousePointer2 className="h-7 w-7" fill="#ffffff" strokeWidth={1.6} />
              </span>
            ) : null}
          </div>

          <div aria-live="polite">
            <p className={styles.hint}>
              {done ? c.done : inside.length === 0 ? c.tapHint : fill(c.progress, { n: num(inside.length) })}
            </p>
            <div className={styles.track} aria-hidden="true">
              <div className={styles.trackFill} style={{ transform: `scaleX(${inside.length / PIECES.length})` }} />
            </div>
          </div>
          <div className="mt-4 flex justify-center">
            {done ? (
              <Link href="/onboarding" className={`${styles.btn} ${styles.btnEm}`}>
                {c.startHere}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  takeOver();
                  setInside(PIECES.map((p) => p.id));
                }}
                className={`${styles.btn} ${styles.btnAmber}`}
              >
                <Wand2 className="h-4 w-4" aria-hidden="true" />
                {c.allIn}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

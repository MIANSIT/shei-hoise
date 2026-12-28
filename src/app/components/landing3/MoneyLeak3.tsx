"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Megaphone, PhoneCall, ShieldCheck, Truck } from "lucide-react";
import { useHome3, fill } from "./useHome3";
import styles from "./home3.module.css";

const SQUARES = 40;
const CATCH_OPTIONS = [10, 25, 50] as const;

interface SliderProps {
  label: string;
  hint?: string;
  value: number;
  shown: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}

function Slider({ label, hint, value, shown, min, max, step, onChange }: SliderProps) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className={`${styles.field} block`}>
      <span className={styles.fieldHead}>
        <span className={styles.fieldLabel}>
          {label}
          {hint ? <span className={styles.fieldHint}>{hint}</span> : null}
        </span>
        <span className={styles.fieldVal}>{shown}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={styles.range}
        style={{ "--p": `${pct}%` } as CSSProperties}
      />
    </label>
  );
}

/**
 * The money a COD shop loses to returned parcels: courier charges paid both
 * ways, and ad money that taught Facebook to find more people who never pay.
 */
export function MoneyLeak3() {
  const { copy, num, tk } = useHome3();
  const c = copy.money;
  const [orders, setOrders] = useState(300);
  const [rate, setRate] = useState(20);
  const [courier, setCourier] = useState(120);
  const [ads, setAds] = useState(30000);
  const [caught, setCaught] = useState<number>(25);

  const returned = Math.round((orders * rate) / 100);
  const courierLoss = returned * courier;
  const adsLoss = (ads * rate) / 100;
  const loss = courierLoss + adsLoss;
  const red = Math.round((rate / 100) * SQUARES);
  const perSquare = Math.max(1, Math.round(orders / SQUARES));

  return (
    <section id="money" className={styles.sec}>
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h2 className={`${styles.display} ${styles.h2}`}>{c.title}</h2>
          <p className={styles.lead}>{c.sub}</p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          <div className={styles.panel}>
            <Slider label={c.orders} value={orders} shown={num(orders)} min={50} max={3000} step={50} onChange={setOrders} />
            <Slider label={c.rate} hint={c.rateHint} value={rate} shown={`${num(rate)}%`} min={5} max={50} step={1} onChange={setRate} />
            <Slider label={c.courier} hint={c.courierHint} value={courier} shown={tk(courier)} min={60} max={250} step={10} onChange={setCourier} />
            <Slider label={c.ads} value={ads} shown={tk(ads)} min={0} max={200000} step={5000} onChange={setAds} />
            <div className={styles.dots} aria-hidden="true">
              {Array.from({ length: SQUARES }, (_, i) => (
                <span key={i} className={`${styles.dot} ${i >= SQUARES - red ? styles.dotBad : ""}`} />
              ))}
            </div>
            <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>
              {fill(c.gridNote, { n: num(perSquare) })}
            </p>
          </div>

          <div className={styles.lossCard} aria-live="polite">
            <div className={styles.lossTop}>
              <p className="font-bold" style={{ color: "#fca5a5" }}>{c.lose}</p>
              <p className={styles.lossNum}>{tk(loss)}</p>
              <p className="mt-1 text-sm" style={{ color: "#b7c6d3" }}>
                {c.perMonth} · {fill(c.perYear, { amount: tk(loss * 12) })}
              </p>
              <div className={styles.lossRow}>
                <Truck className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "#f7c548" }} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  {c.courierLoss}
                  <small>{fill(c.courierSub, { n: num(returned) })}</small>
                </div>
                <b className="shrink-0">{tk(courierLoss)}</b>
              </div>
              <div className={styles.lossRow}>
                <Megaphone className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "#f7c548" }} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  {c.adsLoss}
                  <small>{c.adsSub}</small>
                </div>
                <b className="shrink-0">{tk(adsLoss)}</b>
              </div>
            </div>
            <div className={styles.keepBox}>
              <p className="text-sm font-bold">{c.catch}</p>
              <div className="mt-2.5 flex gap-2">
                {CATCH_OPTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={caught === p}
                    onClick={() => setCaught(p)}
                    className="min-h-[2.6rem] flex-1 rounded-full text-sm font-extrabold"
                    style={
                      caught === p
                        ? { background: "#12c98b", color: "#04261a" }
                        : { border: "1.5px solid rgba(255,255,255,0.25)", color: "#ffffff" }
                    }
                  >
                    {num(p)}%
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm" style={{ color: "#b7c6d3" }}>{c.keep}</p>
              <p className={styles.keepNum}>{tk((loss * caught) / 100)}</p>
              <p className="mt-1 text-xs" style={{ color: "#8fa3b4" }}>{c.keepNote}</p>
              <Link href="/onboarding" className={`${styles.btn} ${styles.btnEm} mt-4 w-full`}>
                {copy.hero.primary}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className={styles.howCard}>
            <span className={styles.howIcon}>
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-extrabold">{c.how1}</p>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>{c.how1b}</p>
            </div>
          </div>
          <div className={styles.howCard}>
            <span className={styles.howIcon}>
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-extrabold">{c.how2}</p>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>{c.how2b}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

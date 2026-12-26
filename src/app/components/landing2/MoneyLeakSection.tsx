"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, PhoneCall, ShieldCheck, Target, TrendingDown } from "lucide-react";
import { useLanguageStore } from "@/lib/store/languageStore";
import { toLocalDigits } from "@/lib/i18n/numeral";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { MONEY_LEAK_COPY } from "./moneyLeakCopy";
import styles from "./moneyLeak.module.css";

interface SliderSpec {
  min: number;
  max: number;
  step: number;
}

const ORDERS: SliderSpec = { min: 20, max: 3000, step: 10 };
const RETURN_RATE: SliderSpec = { min: 0, max: 50, step: 1 };
const COURIER: SliderSpec = { min: 40, max: 300, step: 5 };
const ADS: SliderSpec = { min: 0, max: 300000, step: 1000 };
const CATCH_OPTIONS = [10, 25, 50] as const;

const GROUPING = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/**
 * Eases a shown number toward its target so changes read as movement, not a
 * jump. Shows the target straight away when the reader asks for less motion.
 * @returns the number to render this frame
 */
function useAnimatedNumber(target: number): number {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = fromRef.current;
    if (reduce || from === target) {
      fromRef.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const duration = 450;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const value = from + (target - from) * eased;
      fromRef.current = value;
      setShown(value);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}

interface RangeProps {
  id: string;
  label: string;
  hint?: string;
  value: number;
  spec: SliderSpec;
  display: string;
  onChange: (value: number) => void;
}

function Range({ id, label, hint, value, spec, display, onChange }: RangeProps) {
  const percent = ((value - spec.min) / (spec.max - spec.min)) * 100;
  return (
    <div className={styles.field}>
      <div className={styles.fieldHead}>
        <label htmlFor={id} className={styles.label}>
          {label}
          {hint ? <span className={styles.hint}>{hint}</span> : null}
        </label>
        <output htmlFor={id} className={styles.value}>
          {display}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={styles.range}
        style={{ ["--p" as string]: `${percent}%` }}
      />
    </div>
  );
}

/**
 * Lets a shop owner put in their own orders, return rate, courier charge and
 * ad spend, and shows what failed COD deliveries cost them, then how the COD
 * risk check and the held Purchase event reduce it.
 */
export function MoneyLeakSection() {
  const lang = useLanguageStore((s) => s.lang);
  const copy = MONEY_LEAK_COPY[lang];
  const router = useRouter();

  const [orders, setOrders] = useState(300);
  const [returnRate, setReturnRate] = useState(20);
  const [courier, setCourier] = useState(120);
  const [ads, setAds] = useState(30000);
  const [caught, setCaught] = useState<(typeof CATCH_OPTIONS)[number]>(25);

  const failed = Math.round((orders * returnRate) / 100);
  const courierLoss = failed * courier;
  const adsLoss = Math.round((ads * returnRate) / 100);
  const total = courierLoss + adsLoss;
  const kept = Math.round((total * caught) / 100);

  const shownTotal = useAnimatedNumber(total);
  const shownKept = useAnimatedNumber(kept);

  const num = (value: number) => toLocalDigits(GROUPING.format(Math.round(value)), lang);
  const taka = (value: number) => `৳${num(value)}`;
  const courierShare = total > 0 ? courierLoss / total : 0;

  return (
    <section id="money-leak" className={styles.section}>
      <div aria-hidden="true" className={styles.wash} />
      <div className="relative mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <SectionEyebrow>{copy.eyebrow}</SectionEyebrow>
          <h2 className={styles.title}>{copy.title}</h2>
          <p className={styles.sub}>{copy.sub}</p>
        </div>

        <div className="mt-10 grid gap-5 lg:mt-14 lg:grid-cols-[1.05fr_1fr]">
          <div className={styles.inputs}>
            <Range
              id="ml-orders"
              label={copy.ordersLabel}
              value={orders}
              spec={ORDERS}
              display={num(orders)}
              onChange={setOrders}
            />
            <Range
              id="ml-return"
              label={copy.returnLabel}
              hint={copy.returnHint}
              value={returnRate}
              spec={RETURN_RATE}
              display={`${num(returnRate)}%`}
              onChange={setReturnRate}
            />
            <Range
              id="ml-courier"
              label={copy.courierLabel}
              hint={copy.courierHint}
              value={courier}
              spec={COURIER}
              display={taka(courier)}
              onChange={setCourier}
            />
            <Range
              id="ml-ads"
              label={copy.adsLabel}
              value={ads}
              spec={ADS}
              display={taka(ads)}
              onChange={setAds}
            />
          </div>

          <div className={styles.result} aria-live="polite">
            <div aria-hidden="true" className={styles.resultGlow} />
            <p className={styles.resultLabel}>
              <TrendingDown className="h-4 w-4" aria-hidden="true" />
              {copy.resultTitle}
            </p>
            <p className={styles.total}>
              {taka(shownTotal)}
              <span className={styles.totalUnit}>{copy.perMonth}</span>
            </p>
            <p className={styles.year}>{copy.perYear.replace("{amount}", taka(total * 12))}</p>

            <div className={styles.split} aria-hidden="true">
              <span className={styles.splitCourier} style={{ transform: `scaleX(${courierShare})` }} />
            </div>

            <ul className={styles.breakdown}>
              <li>
                <span className={`${styles.dot} ${styles.dotCourier}`} aria-hidden="true" />
                <span className="flex-1">
                  {copy.courierLoss}
                  <span className={styles.small}>
                    {copy.failedOrders.replace("{count}", num(failed))}
                  </span>
                </span>
                <strong>{taka(courierLoss)}</strong>
              </li>
              <li>
                <span className={`${styles.dot} ${styles.dotAds}`} aria-hidden="true" />
                <span className="flex-1">
                  {copy.adsLoss}
                  <span className={styles.small}>{copy.adsNote}</span>
                </span>
                <strong>{taka(adsLoss)}</strong>
              </li>
            </ul>
          </div>
        </div>

        <h3 className={styles.howTitle}>{copy.howTitle}</h3>
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <div className={styles.how}>
            <span className={`${styles.howIcon} ${styles.howIconGreen}`}>
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </span>
            <h4 className={styles.howHead}>{copy.how1Title}</h4>
            <p className={styles.howBody}>{copy.how1Body}</p>
          </div>
          <div className={styles.how}>
            <span className={`${styles.howIcon} ${styles.howIconBlue}`}>
              <Target className="h-5 w-5" aria-hidden="true" />
            </span>
            <h4 className={styles.howHead}>{copy.how2Title}</h4>
            <p className={styles.howBody}>{copy.how2Body}</p>
          </div>
          <div className={`${styles.how} ${styles.keep} md:col-span-2 lg:col-span-1`}>
            <span className={`${styles.howIcon} ${styles.howIconKeep}`}>
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className={styles.howBody}>{copy.catchLabel}</p>
            <div className={styles.chips} role="radiogroup" aria-label={copy.catchLabel}>
              {CATCH_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={caught === option}
                  onClick={() => setCaught(option)}
                  className={`${styles.chip} ${caught === option ? styles.chipOn : ""}`}
                >
                  {num(option)}%
                </button>
              ))}
            </div>
            <p className={styles.keepResult}>
              {copy.catchResult.replace("{amount}", taka(shownKept))}
            </p>
            <p className={styles.small}>{copy.catchNote}</p>
          </div>
        </div>

        <div className="mt-10 text-center">
          <button type="button" onClick={() => router.push("/onboarding")} className={styles.cta}>
            {copy.cta}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <p className={styles.ctaFine}>{copy.ctaFine}</p>
        </div>
      </div>
    </section>
  );
}

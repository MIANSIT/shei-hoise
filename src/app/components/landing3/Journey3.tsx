"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  ChevronLeft,
  LayoutDashboard,
  Package,
  PhoneCall,
  Search,
  ShieldAlert,
  ShoppingBag,
  Truck,
  Users,
} from "lucide-react";
import { useHome3, fill } from "./useHome3";
import type { Home3Copy } from "./home3Copy";
import styles from "./home3.module.css";

const STEPS = 6;
/** Steps 1-3 happen on the customer's phone, 4-6 on the owner's dashboard. */
const CUSTOMER_STEPS = 3;

interface MockProps {
  step: number;
  c: Home3Copy["journey"];
  shop: string;
  tk: (n: number) => string;
  num: (n: number) => string;
}

/** What the customer's phone shows at steps 1-3. */
function PhoneScreen({ step, c, shop, tk }: MockProps) {
  if (step === 0) {
    return (
      <div className={styles.jScreen}>
        <div className={styles.msHead}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className={styles.msAvatar}>{shop.slice(0, 1)}</span>
          <span className="min-w-0">
            <span className="block truncate text-[0.78rem] font-extrabold">{shop}</span>
            <span className="block text-[0.6rem]" style={{ color: "#16a34a" }}>● {c.active}</span>
          </span>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-3">
          <p className={styles.bIn}>{c.m1q}</p>
          <div className={styles.bOut}>
            {c.m1a}
            <div className={styles.linkCard}>
              <span className={styles.linkImg}>👗</span>
              <span className="min-w-0 p-2">
                <span className="block truncate text-[0.72rem] font-extrabold">{shop}</span>
                <span className="block truncate font-mono text-[0.6rem]" style={{ color: "#64748b" }}>
                  sheihoise.com/perfect-bd
                </span>
              </span>
            </div>
          </div>
        </div>
        <div className={styles.msInput}>Aa</div>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className={styles.jScreen}>
        <div className={styles.shopTop}>
          <span className="font-extrabold">{shop}</span>
          <span className="flex gap-2">
            <Search className="h-4 w-4" aria-hidden="true" />
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <div className="flex h-32 items-center justify-center text-6xl" style={{ background: "#f4eedd" }}>
          👗
        </div>
        <div className="flex-1 p-3">
          <p className="font-extrabold">{c.product}</p>
          <p className="text-lg font-extrabold" style={{ color: "#087a4f" }}>
            {tk(1450)}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs">
            <span style={{ color: "#6b7785" }}>{c.size}</span>
            {["M", "L", "XL"].map((s, i) => (
              <span key={s} className={`${styles.pill} ${i === 1 ? styles.pillOn : ""}`}>
                {s}
              </span>
            ))}
          </div>
          <p className={`${styles.mBtn} mt-4`}>{c.addCart}</p>
        </div>
      </div>
    );
  }
  return (
    <div className={styles.jScreen}>
      <div className={styles.shopTop}>
        <span className="font-extrabold">{shop}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className={styles.mField}>
          <small>{c.name}</small>Rina Akter
        </p>
        <p className={styles.mField}>
          <small>{c.phone}</small>01712-345678
        </p>
        <p className={styles.mField}>
          <small>{c.address}</small>Mirpur 10, Dhaka
        </p>
        <p className="flex items-center gap-2 py-1 text-xs font-bold">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full" style={{ background: "#12c98b", color: "#fff" }}>
            <Check className="h-3 w-3" aria-hidden="true" />
          </span>
          {c.cod}
        </p>
        <p className={styles.mBtn}>{c.place}</p>
        <p className={styles.placedToast}>
          <Check className="h-4 w-4" aria-hidden="true" /> {c.placed}
        </p>
      </div>
    </div>
  );
}

/** What the owner's dashboard shows at steps 4-6. */
function DashScreen({ step, c, tk, num }: MockProps) {
  const nav = [LayoutDashboard, ShoppingBag, Package, Users, BarChart3];
  const active = step === 5 ? 4 : 1;
  let body;
  if (step === 3) {
    body = (
      <>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-extrabold">Rina Akter</p>
            <p className="font-mono text-xs" style={{ color: "#64748b" }}>01712-345678</p>
          </div>
          <span className={`${styles.badge} ${styles.bPending}`}>#1042</span>
        </div>
        <p className="mt-3 text-xs font-bold" style={{ color: "#52616e" }}>{c.riskMeter}</p>
        <div className={styles.riskBar}>
          <span style={{ width: "37.5%", background: "#12c98b" }} />
          <span style={{ width: "62.5%", background: "#e5484d" }} />
        </div>
        <div className="mt-1 flex justify-between text-xs font-bold">
          <span style={{ color: "#087a4f" }}>{c.took} {num(3)}</span>
          <span style={{ color: "#b42318" }}>{c.returned} {num(5)}</span>
        </div>
        <p className="mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold" style={{ background: "#fdf0c8", color: "#7a4b00" }}>
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          {c.risk}
        </p>
        <p className="mt-2 text-[0.7rem]" style={{ color: "#52616e" }}>{c.held}</p>
      </>
    );
  } else if (step === 4) {
    const stages = [c.booked, c.picked, c.onWay, c.deliveredStep];
    body = (
      <>
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: "#e2f8ee", color: "#087a4f" }}>
            <Truck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-extrabold">Pathao</p>
            <p className="truncate text-xs" style={{ color: "#64748b" }}>
              {c.consignment} · <span className="font-mono">DT2812A9K</span>
            </p>
          </div>
        </div>
        <ol className="mt-4 space-y-2.5">
          {stages.map((label, i) => (
            <li key={label} className="flex items-center gap-2.5 text-xs font-bold">
              <span className={`${styles.tlDot} ${i < 3 ? styles.tlOn : ""}`}>
                {i < 3 ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" /> : null}
              </span>
              <span style={{ color: i < 3 ? "#0b2236" : "#94a3b8" }}>{label}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 flex items-center gap-2 text-[0.7rem]" style={{ color: "#52616e" }}>
          <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" /> Rina Akter · Mirpur 10
        </p>
      </>
    );
  } else {
    body = (
      <>
        {[
          [c.sale, tk(1450), "#0b2236"],
          [c.cost, `− ${tk(780)}`, "#b42318"],
          [c.delivery, `− ${tk(70)}`, "#b42318"],
        ].map(([label, value, color]) => (
          <p key={label} className="flex justify-between border-b py-1.5 text-xs" style={{ borderColor: "#efe8d6" }}>
            <span>{label}</span>
            <span className="font-bold" style={{ color }}>{value}</span>
          </p>
        ))}
        <p className="mt-2 flex items-center justify-between rounded-xl px-3 py-2" style={{ background: "#12c98b", color: "#04261a" }}>
          <span className="text-xs font-bold">{c.profit}</span>
          <span className="text-lg font-extrabold">{tk(600)}</span>
        </p>
        <p className="mt-3 text-[0.7rem] font-bold" style={{ color: "#52616e" }}>{c.thisWeek}</p>
        <div className={styles.weekBars}>
          {[35, 52, 44, 66, 58, 80, 92].map((h, i) => (
            <span key={i} style={{ height: `${h}%` }} />
          ))}
        </div>
      </>
    );
  }
  return (
    <div className={styles.dashFrame}>
      <div className={styles.dashBar}>
        <span className={styles.wd} style={{ background: "#ff5f57" }} />
        <span className={styles.wd} style={{ background: "#febc2e" }} />
        <span className={styles.wd} style={{ background: "#28c840" }} />
        <span className="ml-2 truncate text-[0.7rem]">sheihoise.com/dashboard</span>
      </div>
      <div className="flex">
        <div className={styles.dashNav}>
          {nav.map((Icon, i) => (
            <span key={i} className={i === active ? styles.dashNavOn : ""}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1 p-3 text-[#0b2236] sm:p-4">{body}</div>
      </div>
    </div>
  );
}

/** One order, step by step: tabs on top, then the screen the step happens on and its words. */
export function Journey3() {
  const { copy, num, tk } = useHome3();
  const c = copy.journey;
  const shop = copy.hero.phoneShop;
  const [step, setStep] = useState(0);
  const tabs = [c.t1, c.t2, c.t3, c.t4, c.t5, c.t6];
  const heads = [c.h1, c.h2, c.h3, c.h4, c.h5, c.h6];
  const bodies = [c.b1, c.b2, c.b3, c.b4, c.b5, c.b6];
  const onPhone = step < CUSTOMER_STEPS;
  const mockProps = { step, c, shop, tk, num };

  return (
    <section id="journey" className={`${styles.sec} ${styles.cream2}`}>
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h2 className={`${styles.display} ${styles.h2}`}>{c.title}</h2>
          <p className={styles.lead}>{c.sub}</p>
        </div>

        <div className={`${styles.tabs} mt-8`} role="tablist">
          {tabs.map((t, i) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={step === i}
              onClick={() => setStep(i)}
              className={`${styles.tab} ${i < step ? styles.tabDone : ""} ${step === i ? styles.tabOn : ""}`}
            >
              <b>{num(i + 1)}</b>
              {t}
            </button>
          ))}
        </div>

        <div className={styles.story} role="tabpanel">
          <div className={`${styles.stage2} order-1 lg:order-2`}>
            <p className={styles.sideTag}>{onPhone ? c.customerSide : c.ownerSide}</p>
            <div key={step} className={styles.jIn}>
              {onPhone ? (
                <div className={styles.jPhone}>
                  <PhoneScreen {...mockProps} />
                </div>
              ) : (
                <DashScreen {...mockProps} />
              )}
            </div>
          </div>
          <div className="order-2 lg:order-1">
            <p className={styles.stepLabel}>{fill(c.stepOf, { n: num(step + 1) })}</p>
            <h3 className={`${styles.display} mt-2 text-2xl md:text-3xl`}>{heads[step]}</h3>
            <p className="mt-3 leading-relaxed" style={{ color: "var(--muted)" }}>
              {bodies[step]}
            </p>
            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                disabled={step === 0}
                className={`${styles.btn} ${styles.btnInk}`}
                aria-label={c.back}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{c.back}</span>
              </button>
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) % STEPS)}
                className={`${styles.btn} ${styles.btnDeep} flex-1 sm:flex-none`}
              >
                {step === STEPS - 1 ? `${num(1)}. ${c.t1}` : c.next}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

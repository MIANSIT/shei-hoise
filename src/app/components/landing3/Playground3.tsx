"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, Bell, Check, ChevronDown, Link2, RotateCcw, Search, Undo2 } from "lucide-react";
import type { Lang } from "@/lib/i18n/translations";
import { useHome3, fill } from "./useHome3";
import styles from "./home3.module.css";

const COLORS = ["#087a4f", "#e11d48", "#7c3aed", "#d97706", "#0284c7"] as const;
type ShopType = "pets" | "gadgets" | "clothes" | "beauty" | "food";
const TYPES: readonly { id: ShopType; emoji: string }[] = [
  { id: "pets", emoji: "🐾" },
  { id: "gadgets", emoji: "🎧" },
  { id: "clothes", emoji: "👗" },
  { id: "beauty", emoji: "💄" },
  { id: "food", emoji: "🍯" },
];

interface DemoProduct {
  en: string;
  bn: string;
  emoji: string;
  price: number;
  cost: number;
}

const PRODUCTS: Record<ShopType, readonly DemoProduct[]> = {
  pets: [
    { en: "Cat food 1kg", bn: "ক্যাট ফুড ১ কেজি", emoji: "🐱", price: 650, cost: 420 },
    { en: "Dog food 2kg", bn: "ডগ ফুড ২ কেজি", emoji: "🐶", price: 1350, cost: 900 },
    { en: "Pet collar", bn: "পেট কলার", emoji: "🦮", price: 450, cost: 180 },
    { en: "Chew toy", bn: "খেলনা হাড়", emoji: "🦴", price: 350, cost: 140 },
  ],
  clothes: [
    { en: "Three-piece", bn: "থ্রি-পিস", emoji: "👗", price: 1450, cost: 780 },
    { en: "Printed kurti", bn: "প্রিন্টেড কুর্তি", emoji: "👚", price: 890, cost: 450 },
    { en: "Silk saree", bn: "সিল্ক শাড়ি", emoji: "🥻", price: 2650, cost: 1600 },
    { en: "Hijab set", bn: "হিজাব সেট", emoji: "🧕", price: 550, cost: 250 },
  ],
  beauty: [
    { en: "Vitamin C serum", bn: "ভিটামিন সি সিরাম", emoji: "🧴", price: 1150, cost: 600 },
    { en: "Matte lipstick", bn: "ম্যাট লিপস্টিক", emoji: "💄", price: 650, cost: 300 },
    { en: "Sunscreen", bn: "সানস্ক্রিন", emoji: "☀️", price: 980, cost: 520 },
    { en: "Face wash", bn: "ফেস ওয়াশ", emoji: "🧼", price: 450, cost: 200 },
  ],
  food: [
    { en: "Sundarban honey", bn: "সুন্দরবনের মধু", emoji: "🍯", price: 850, cost: 550 },
    { en: "Mango pickle", bn: "আমের আচার", emoji: "🥭", price: 350, cost: 180 },
    { en: "Pure ghee", bn: "খাঁটি ঘি", emoji: "🧈", price: 1200, cost: 850 },
    { en: "Homemade cookies", bn: "ঘরে বানানো কুকিজ", emoji: "🍪", price: 450, cost: 250 },
  ],
  gadgets: [
    { en: "Wireless earbuds", bn: "ওয়্যারলেস ইয়ারবাড", emoji: "🎧", price: 1850, cost: 1200 },
    { en: "Smart watch", bn: "স্মার্ট ওয়াচ", emoji: "⌚", price: 2990, cost: 2000 },
    { en: "Power bank", bn: "পাওয়ার ব্যাংক", emoji: "🔋", price: 1450, cost: 950 },
    { en: "Phone cover", bn: "ফোন কভার", emoji: "📱", price: 350, cost: 120 },
  ],
};

const START_STOCK = [3, 4, 2, 5] as const;
/** Courier charge for one parcel; a returned one pays it both ways. */
const DELIVERY = 70;

type Status = "pending" | "delivered" | "returned";

interface Order {
  id: number;
  product: DemoProduct;
  customer: { en: string; bn: string };
  status: Status;
}

const CUSTOMERS = [
  { en: "Rina Akter", bn: "রিনা আক্তার" },
  { en: "Sumon Mia", bn: "সুমন মিয়া" },
  { en: "Tania Islam", bn: "তানিয়া ইসলাম" },
  { en: "Arif Hasan", bn: "আরিফ হাসান" },
] as const;
const YOU = { en: "You (test order)", bn: "আপনি (টেস্ট অর্ডার)" } as const;
const DEMO_STATUS: readonly Status[] = ["delivered", "pending", "pending", "returned"];

function demoOrders(type: ShopType): Order[] {
  return CUSTOMERS.map((customer, i) => ({
    id: -1 - i,
    product: PRODUCTS[type][i],
    customer,
    status: DEMO_STATUS[i],
  }));
}

function slugOf(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  return slug || "your-shop";
}

interface Toast {
  key: number;
  warn: boolean;
  text: string;
}

const nameOf = (p: DemoProduct, lang: Lang) => p[lang];

/**
 * Three steps on shared state: build a shop (name, colour, what it sells),
 * order from it on the customer's phone while the owner's phone reacts, and
 * then run those orders on a small dashboard with real profit.
 */
export function Playground3() {
  const { copy, lang, num, tk } = useHome3();
  const c = copy.play;
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(COLORS[0]);
  const [type, setType] = useState<ShopType>("pets");
  const [stock, setStock] = useState<number[]>([...START_STOCK]);
  const [orders, setOrders] = useState<Order[]>(() => demoOrders("pets"));
  const [toast, setToast] = useState<Toast | null>(null);
  const [flashId, setFlashId] = useState<number | null>(null);
  const nextId = useRef(1);

  const shown = name.trim() || c.defaultName;
  const slug = name.trim() ? slugOf(name.trim()) : "perfect-bd";
  const products = PRODUCTS[type];
  const placed = orders.filter((o) => o.id > 0);
  const salesToday = placed.reduce((sum, o) => sum + o.product.price, 0);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const pickType = (t: ShopType) => {
    setType(t);
    setStock([...START_STOCK]);
    setOrders((cur) => [...cur.filter((o) => o.id > 0), ...demoOrders(t)]);
  };

  const order = (i: number) => {
    if (stock[i] <= 0) return;
    const left = stock[i] - 1;
    const product = products[i];
    const id = nextId.current++;
    setStock((cur) => cur.map((s, j) => (j === i ? s - 1 : s)));
    setOrders((cur) => [{ id, product, customer: YOU, status: "pending" }, ...cur]);
    setFlashId(id);
    setToast(
      left === 1
        ? { key: id, warn: true, text: fill(c.lowStock, { item: nameOf(product, lang) }) }
        : { key: id, warn: false, text: `${c.newOrder} · ${nameOf(product, lang)} · ${tk(product.price)}` },
    );
  };

  const setStatus = (id: number, status: Status) =>
    setOrders((cur) => cur.map((o) => (o.id === id ? { ...o, status } : o)));

  const reset = () => {
    setOrders(demoOrders(type));
    setStock([...START_STOCK]);
    setToast(null);
  };

  const delivered = orders.filter((o) => o.status === "delivered");
  const returnedCount = orders.filter((o) => o.status === "returned").length;
  const deliveredSales = delivered.reduce((s, o) => s + o.product.price, 0);
  const lost = returnedCount * DELIVERY * 2;
  const profit = delivered.reduce((s, o) => s + o.product.price - o.product.cost - DELIVERY, 0) - lost;

  const typeLabel: Record<ShopType, string> = { pets: c.pets, clothes: c.clothes, beauty: c.beauty, food: c.food, gadgets: c.gadgets };
  const badge: Record<Status, [string, string]> = {
    pending: [c.pending, styles.bPending],
    delivered: [c.isDelivered, styles.bDone],
    returned: [c.isReturned, styles.bBack],
  };

  return (
    <section id="try" className={styles.sec}>
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.eyebrow}>{c.eyebrow}</span>
          <h2 className={`${styles.display} ${styles.h2}`}>{c.title}</h2>
          <p className={styles.lead}>{c.sub}</p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          {/* Step 1: the builder */}
          <div className={`${styles.panel} space-y-6`}>
            <div>
              <label htmlFor="h3-shop-name" className={styles.label}>
                {c.name}
              </label>
              <input
                id="h3-shop-name"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 40))}
                placeholder={c.namePh}
                className={styles.input}
                autoComplete="off"
              />
            </div>
            <div>
              <p className={styles.label}>{c.color}</p>
              <div className="flex flex-wrap gap-2.5">
                {COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    aria-label={col}
                    aria-pressed={color === col}
                    onClick={() => setColor(col)}
                    className={`${styles.swatch} ${color === col ? styles.swatchOn : ""}`}
                    style={{ background: col }}
                  >
                    {color === col ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className={styles.label}>{c.type}</p>
              <div className="flex flex-wrap gap-2">
                {TYPES.map(({ id, emoji }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={type === id}
                    onClick={() => pickType(id)}
                    className={`${styles.typeBtn} ${type === id ? styles.typeOn : ""}`}
                  >
                    <span aria-hidden="true">{emoji}</span>
                    {typeLabel[id]}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.linkBox}>
              <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--muted)" }}>
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                {c.link}
              </p>
              <p className={styles.linkUrl} style={{ color }}>
                sheihoise.com/{slug}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                {c.linkNote}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col">
              <a href="#phones" className={`${styles.btn} ${styles.btnInk} flex-1`}>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
                {c.orderFrom}
              </a>
              <Link
                href={`/onboarding?store=${encodeURIComponent(name.trim())}`}
                className={`${styles.btn} ${styles.btnDeep} flex-1`}
              >
                {c.makeReal}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Step 2: two connected phones */}
          <div id="phones" className="scroll-mt-24">
            <div className="text-center lg:text-left">
              <span className={styles.eyebrow}>{c.eyebrow2}</span>
              <h3 className={`${styles.display} mt-3 text-2xl md:text-[1.75rem]`}>{c.title2}</h3>
              <p className="mt-2 text-[0.95rem] leading-relaxed" style={{ color: "var(--muted)" }}>
                {c.sub2}
              </p>
            </div>

            <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-center sm:gap-2">
              {/* Customer's phone */}
              <div className="w-full max-w-[18.5rem] sm:flex-1">
                <p className="mb-2 text-center text-xs font-extrabold" style={{ color: "var(--muted)" }}>
                  {c.customerPhone}
                </p>
                <div className={styles.phone}>
                  <div className={`${styles.screen} relative`}>
                    {/* Phones only: the owner's phone is further down, so say what it just got. */}
                    {toast ? (
                      <div key={toast.key} className={`${styles.push} sm:hidden`} aria-hidden="true">
                        <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block text-[0.7rem] font-extrabold">{c.push}</span>
                          <span className="block truncate text-[0.66rem]">{toast.text}</span>
                        </span>
                      </div>
                    ) : null}
                    <div className={styles.shopBar} style={{ background: color }}>
                      <span className={styles.shopLogo} style={{ color }}>
                        {shown.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-extrabold">{shown}</span>
                      <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </div>
                    <div className="mx-3 mt-2.5 rounded-xl px-3 py-2" style={{ background: `${color}1a`, color: "#0b2236" }}>
                      <p className="text-xs font-extrabold" style={{ color }}>
                        {c.banner}
                      </p>
                      <p className="text-[0.65rem]">{c.bannerSub}</p>
                    </div>
                    <div className={styles.prodGrid}>
                      {products.map((p, i) => {
                        const out = stock[i] <= 0;
                        return (
                          <div key={p.en} className={styles.prod}>
                            <div className={styles.prodImg}>
                              <span aria-hidden="true">{p.emoji}</span>
                            </div>
                            <div className="p-1.5">
                              <p className="truncate font-bold">{nameOf(p, lang)}</p>
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-extrabold">{tk(p.price)}</span>
                                <span
                                  className="text-[0.6rem] font-bold"
                                  style={{ color: out ? "#b42318" : stock[i] === 1 ? "#b45309" : "#6b7785" }}
                                >
                                  {out ? c.soldOut : fill(c.left, { n: num(stock[i]) })}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={out}
                                onClick={() => order(i)}
                                className={styles.miniBtn}
                                style={{ background: color }}
                              >
                                {out ? c.soldOut : c.order}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-auto px-3 pb-3 text-center text-[0.62rem]" style={{ color: "#6b7785" }}>
                      {c.tapOrder}
                    </p>
                  </div>
                </div>
              </div>

              {placed.length > 0 ? (
                <a href="#owner-phone" className={`${styles.seeBelow} sm:hidden`}>
                  <span>{fill(c.added, { n: num(placed.length) })}</span>
                  <span className="inline-flex items-center gap-1 font-extrabold">
                    {c.seeBelow}
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </span>
                </a>
              ) : null}

              {/* The live link between them */}
              <div className={`${styles.connector} flex-col sm:mt-48`} aria-hidden="true">
                <span className={`${styles.dashV} sm:hidden`} />
                <span className={styles.liveDot}>
                  <i />
                  {c.live}
                </span>
                <span className={`${styles.dashV} sm:hidden`} />
              </div>

              {/* Owner's phone */}
              <div id="owner-phone" className="w-full max-w-[18.5rem] scroll-mt-24 sm:flex-1">
                <p className="mb-2 text-center text-xs font-extrabold" style={{ color: "var(--muted)" }}>
                  {c.yourPhone}
                </p>
                <div className={styles.phone}>
                  <div className={styles.screen}>
                    <div className="flex items-center justify-between px-4 pb-2 pt-3">
                      <span className="text-sm font-extrabold">{c.app}</span>
                      <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold" style={{ color: "#087a4f" }}>
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        {c.live}
                      </span>
                    </div>
                    <div className="flex gap-2 px-3">
                      <div className={styles.appKpi} style={{ background: "#dbeafe" }}>
                        {c.ordersToday}
                        <b>{num(placed.length)}</b>
                      </div>
                      <div className={styles.appKpi} style={{ background: "#d3f5e6" }}>
                        {c.salesToday}
                        <b>{tk(salesToday)}</b>
                      </div>
                    </div>
                    <div className="mt-3 min-h-[3.2rem]" aria-live="polite">
                      {toast ? (
                        <div key={toast.key} className={`${styles.toast} ${toast.warn ? styles.toastWarn : ""}`}>
                          {toast.text}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex-1 space-y-2 overflow-hidden px-3">
                      {placed.length === 0 ? (
                        <div className="mt-6 text-center">
                          <p className="text-sm font-bold">{c.waiting}</p>
                          <p className="mt-1 text-xs" style={{ color: "#6b7785" }}>
                            {c.waitingSub}
                          </p>
                        </div>
                      ) : (
                        placed.slice(0, 5).map((o) => (
                          <div key={o.id} className={styles.feedRow}>
                            <span className="text-lg" aria-hidden="true">{o.product.emoji}</span>
                            <span className="min-w-0 flex-1 truncate font-bold">{nameOf(o.product, lang)}</span>
                            <span className="font-extrabold">{tk(o.product.price)}</span>
                          </div>
                        ))
                      )}
                    </div>
                    <p className="px-3 pb-3 pt-2 text-center text-[0.62rem]" style={{ color: "#6b7785" }}>
                      {c.demoNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Step 3: the dashboard */}
        <div className="mt-12">
          <div className={styles.head}>
            <span className={styles.eyebrow}>{c.eyebrow3}</span>
            <h3 className={`${styles.display} ${styles.h2}`}>{c.title3}</h3>
            <p className={styles.lead}>{c.sub3}</p>
          </div>
          <div className={`${styles.window} mt-8`}>
            <div className={styles.windowBar}>
              <span className={styles.wd} style={{ background: "#ff5f57" }} />
              <span className={styles.wd} style={{ background: "#febc2e" }} />
              <span className={styles.wd} style={{ background: "#28c840" }} />
              <span className="ml-2 truncate">{shown}</span>
            </div>
            <div className="p-4 md:p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-live="polite">
                <div className={`${styles.kpi} ${styles.kBlue}`}>
                  <p className="text-sm font-bold">{c.delivered}</p>
                  <p>{tk(deliveredSales)}</p>
                </div>
                <div className={`${styles.kpi} ${styles.kGreen}`}>
                  <p className="text-sm font-bold">{c.realProfit}</p>
                  <p>{profit < 0 ? `−${tk(-profit)}` : tk(profit)}</p>
                </div>
                <div className={`${styles.kpi} ${styles.kRed}`}>
                  <p className="text-sm font-bold">{c.lost}</p>
                  <p>{lost > 0 ? `−${tk(lost)}` : tk(0)}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2.5">
                {orders.map((o) => {
                  const [label, cls] = badge[o.status];
                  return (
                    <div key={o.id} className={`${styles.oRow} ${o.id === flashId ? styles.flash : ""}`}>
                      <span className="text-2xl" aria-hidden="true">{o.product.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold">{nameOf(o.product, lang)}</p>
                        <p className="truncate text-xs" style={{ color: "var(--muted)" }}>
                          {o.customer[lang]} · {tk(o.product.price)}
                        </p>
                      </div>
                      <span className={`${styles.badge} ${cls}`}>{label}</span>
                      <div className="flex w-full gap-2 sm:w-auto">
                        {o.status === "pending" ? (
                          <>
                            <button type="button" onClick={() => setStatus(o.id, "delivered")} className={`${styles.sBtn} ${styles.sBtnEm} flex-1 justify-center sm:flex-none`}>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              {c.markDelivered}
                            </button>
                            <button type="button" onClick={() => setStatus(o.id, "returned")} className={`${styles.sBtn} flex-1 justify-center sm:flex-none`}>
                              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {c.markReturned}
                            </button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setStatus(o.id, "pending")} className={`${styles.sBtn} flex-1 justify-center sm:flex-none`}>
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            {c.undo}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
                  {c.note}
                </p>
                <button type="button" onClick={reset} className={`${styles.sBtn} shrink-0 justify-center`}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {c.reset}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

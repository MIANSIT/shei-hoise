"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronDown, Minus, MessageCircle, Sparkles } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { SectionEyebrow } from "./SectionEyebrow";
import type { PublicPlan } from "@/lib/queries/subscription/getPublicPlans";
import { isCustomPriced } from "@/lib/utils/customPricing";
import { isFreePlan, type PlanBillingCycle } from "@/lib/utils/billingCycle";
import { CURRENCY_ICONS, Currency } from "@/lib/types/enums";
import { CONTACT_INFO } from "@/lib/store/contact";
import { buildWhatsAppUrl } from "@/lib/utils/whatsappLink";
import { useLanguageStore } from "@/lib/store/languageStore";
import { PLAN_PRICING_COPY, type PlanPricingCopy } from "./planPricingCopy";
import styles from "./planPricing.module.css";

type FeatureKey = keyof PlanPricingCopy["features"];

/** Comparison rows, grouped. Ticks come from each plan's live feature flags. */
const MATRIX: readonly { group: "compareSell" | "compareGrow" | "compareRun"; keys: readonly FeatureKey[] }[] = [
  {
    group: "compareSell",
    keys: ["orders", "products", "customers", "online_payment", "storefront_design", "custom_store_design", "custom_domain", "customer_membership", "pos"],
  },
  {
    group: "compareGrow",
    keys: ["qr", "meta_pixel", "conversion_api", "seo_tools", "analytics", "courier_tracking", "priority_support", "api_access"],
  },
  {
    group: "compareRun",
    keys: [
      "profit_loss", "expense_tracking", "export_data", "product_csv_export", "advanced_reports", "staff_accounts", "brands", "barcode",
      "bulk_import", "vendor_flow", "multi_branch", "stock_management", "opening_cash", "balance_sheet", "money_tracker", "investor_money", "trader_price_export",
    ],
  },
];

/** Which new features a plan card names first. */
const CARD_ORDER: readonly FeatureKey[] = [
  "orders", "products", "customers", "online_payment", "courier_tracking", "profit_loss", "meta_pixel", "conversion_api", "staff_accounts",
  "custom_domain", "storefront_design", "expense_tracking", "analytics", "advanced_reports", "pos", "multi_branch", "barcode", "brands",
  "api_access", "bulk_import", "vendor_flow", "balance_sheet", "money_tracker", "investor_money", "stock_management", "seo_tools",
  "priority_support", "export_data", "product_csv_export", "qr", "custom_store_design", "customer_membership", "opening_cash", "trader_price_export",
];

const CARD_POINTS = 5;

const LIMITS = [
  { key: "max_images_per_product", label: "capImages" },
  { key: "max_variants_per_product", label: "capVariants" },
  { key: "max_coupons", label: "capCoupons" },
  { key: "max_staff", label: "capStaff" },
] as const;

const CYCLE_MONTHS: Record<PlanBillingCycle, number> = { monthly: 1, half_yearly: 6, yearly: 12 };

function flagOf(plan: PublicPlan, key: FeatureKey): boolean | undefined {
  const features = plan.features;
  if (!features || typeof features !== "object" || Array.isArray(features)) return undefined;
  const value = (features as Record<string, unknown>)[key];
  return typeof value === "boolean" ? value : undefined;
}

/**
 * What each plan includes. A plan also has everything the plans below it
 * have (Gold does not list Orders, but it has them), unless its own flag
 * says false.
 * @returns plan id → included features
 */
function includedByPlan(plans: readonly PublicPlan[]): Map<string, Set<FeatureKey>> {
  const keys = MATRIX.flatMap((group) => group.keys);
  const result = new Map<string, Set<FeatureKey>>();
  let below = new Set<FeatureKey>();
  for (const plan of plans) {
    const own = new Set<FeatureKey>(keys.filter((key) => flagOf(plan, key) ?? below.has(key)));
    result.set(plan.id, own);
    below = own;
  }
  return result;
}

function limitOf(plan: PublicPlan, key: string): number | null {
  const limits = plan.limits;
  if (!limits || typeof limits !== "object" || Array.isArray(limits)) return null;
  const value = (limits as Record<string, unknown>)[key];
  return typeof value === "number" ? value : null;
}

function priceFor(plan: PublicPlan, cycle: PlanBillingCycle): { price: number; cycle: PlanBillingCycle } {
  if (cycle === "half_yearly" && plan.price_half_yearly > 0) return { price: plan.price_half_yearly, cycle };
  if (cycle === "yearly" && plan.price_yearly > 0) return { price: plan.price_yearly, cycle };
  return { price: plan.price_monthly, cycle: "monthly" };
}

type Tone = "base" | "gold" | "pro";

/**
 * A pricing card that moves a little: it tilts towards the mouse or a
 * finger, and drifts against the scroll so the row feels alive on a phone.
 * Frames write the transform directly and stop once the card settles.
 */
function MovingCard({ tone, children }: { tone: Tone; children: ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const card = cardRef.current;
    if (!wrap || !card) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.5 : 1;
    const s = { rx: 0, ry: 0, tx: 0, ty: 0, shift: 0, tshift: 0, raf: 0 };

    const frame = () => {
      s.rx += (s.tx - s.rx) * 0.12;
      s.ry += (s.ty - s.ry) * 0.12;
      s.shift += (s.tshift - s.shift) * 0.12;
      card.style.transform = `translateY(${s.shift.toFixed(2)}px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg)`;
      const settled = Math.abs(s.tx - s.rx) < 0.01 && Math.abs(s.ty - s.ry) < 0.01 && Math.abs(s.tshift - s.shift) < 0.05;
      s.raf = settled ? 0 : requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!s.raf) s.raf = requestAnimationFrame(frame);
    };

    const aim = (e: PointerEvent) => {
      const r = wrap.getBoundingClientRect();
      s.ty = ((e.clientX - r.left) / r.width - 0.5) * 12 * calm;
      s.tx = -((e.clientY - r.top) / r.height - 0.5) * 10 * calm;
      kick();
    };
    const rest = () => {
      s.tx = 0;
      s.ty = 0;
      kick();
    };
    const onScroll = () => {
      const r = wrap.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.bottom < 0 || r.top > vh) return;
      const off = (r.top + r.height / 2 - vh / 2) / vh;
      s.tshift = Math.max(-1, Math.min(1, off)) * 18 * calm;
      kick();
    };

    wrap.addEventListener("pointermove", aim);
    wrap.addEventListener("pointerdown", aim);
    wrap.addEventListener("pointerleave", rest);
    wrap.addEventListener("pointerup", rest);
    wrap.addEventListener("pointercancel", rest);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      wrap.removeEventListener("pointermove", aim);
      wrap.removeEventListener("pointerdown", aim);
      wrap.removeEventListener("pointerleave", rest);
      wrap.removeEventListener("pointerup", rest);
      wrap.removeEventListener("pointercancel", rest);
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(s.raf);
    };
  }, []);

  return (
    <div ref={wrapRef} className={`${styles.wrap} ${styles[tone]}`}>
      <div aria-hidden="true" className={styles.glow} />
      <div ref={cardRef} className={styles.ring}>
        <div className={styles.card}>{children}</div>
      </div>
    </div>
  );
}

interface PlanPricingProps {
  plans: readonly PublicPlan[];
}

/**
 * Plans, read live from `subscription_plans` on the server. A cycle switch
 * (monthly, 6 months, yearly) with the saving; a card per plan with who it
 * is for, its limits at a glance and what it adds over the plan before; and
 * a table of every feature that opens on demand.
 */
export function PlanPricing({ plans }: PlanPricingProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const lang = useLanguageStore((st) => st.lang);
  const copy = PLAN_PRICING_COPY[lang];
  const [cycle, setCycle] = useState<PlanBillingCycle>("monthly");
  const [compare, setCompare] = useState(false);
  const included = includedByPlan(plans);
  const has = (plan: PublicPlan, key: FeatureKey) => included.get(plan.id)?.has(key) ?? false;
  const whatsAppUrl = buildWhatsAppUrl({ phone: CONTACT_INFO.phone, greeting: t.plans.enterpriseGreeting });

  const cycles: { value: PlanBillingCycle; label: string }[] = [
    { value: "monthly", label: copy.cycleMonthly },
    { value: "half_yearly", label: copy.cycleHalf },
    { value: "yearly", label: copy.cycleYearly },
  ];
  const per: Record<PlanBillingCycle, string> = {
    monthly: copy.perMonth,
    half_yearly: copy.perHalf,
    yearly: copy.perYear,
  };
  const limitText = (value: number | null) =>
    value === null || value === 0 ? null : value < 0 ? copy.unlimited : n(value);
  const nameOf = (plan: PublicPlan) => (isCustomPriced(plan) ? t.plans.enterpriseName : plan.name);
  const taglineOf = (plan: PublicPlan) => {
    if (isCustomPriced(plan)) return t.plans.enterpriseTagline;
    if (plan.slug === "free") return t.plans.freeTagline;
    if (plan.slug === "gold") return t.plans.goldTagline;
    if (plan.slug === "pro") return t.plans.proTagline;
    return plan.description ?? "";
  };
  const priceLine = (plan: PublicPlan) => {
    if (isCustomPriced(plan)) return t.plans.enterprisePrice;
    const { price, cycle: shown } = priceFor(plan, cycle);
    const currency = CURRENCY_ICONS[plan.currency.trim() as Currency] ?? plan.currency;
    return `${currency}${n(price.toLocaleString("en-US"))}${isFreePlan(plan) ? "" : per[shown]}`;
  };

  return (
    <section id="pricing" className="relative overflow-hidden bg-muted/40 px-4 py-14 md:px-8 md:py-20">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <SectionEyebrow>{t.landing.pricingEyebrow}</SectionEyebrow>
          <h2 className="text-3xl font-black tracking-tight md:text-5xl">{t.landing.pricingTitle}</h2>
          <p className="mt-4 text-lg text-muted-foreground">{copy.sub}</p>

          <div role="group" className="mt-8 inline-flex items-center gap-1 rounded-full border border-border bg-background p-1 shadow-sm">
            {cycles.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={cycle === c.value}
                onClick={() => setCycle(c.value)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors sm:px-5 ${
                  cycle === c.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-12 grid items-stretch gap-8 md:grid-cols-2 xl:grid-cols-4 xl:gap-6">
          {plans.map((plan, index) => {
            const custom = isCustomPriced(plan);
            const free = !custom && isFreePlan(plan);
            const tone: Tone = plan.is_featured ? "pro" : plan.slug === "gold" ? "gold" : "base";
            const sub = styles.sub;
            const previous = index > 0 ? plans[index - 1] : null;
            const added = CARD_ORDER.filter((key) => has(plan, key) && !(previous && has(previous, key)));
            const { price, cycle: shown } = priceFor(plan, cycle);
            const months = CYCLE_MONTHS[shown];
            const save = !free && !custom && months > 1 ? Math.round((1 - price / (plan.price_monthly * months)) * 100) : 0;
            const currency = CURRENCY_ICONS[plan.currency.trim() as Currency] ?? plan.currency;

            return (
              <MovingCard key={plan.id} tone={tone}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-black">{nameOf(plan)}</h3>
                  {plan.is_featured && (
                    <span className={styles.badge}>
                      <Sparkles className="h-3 w-3" aria-hidden="true" /> {copy.mostPopular}
                    </span>
                  )}
                </div>
                <p className={`mt-2 min-h-[2.5rem] text-sm leading-snug ${sub}`}>{taglineOf(plan)}</p>

                <div className="mt-5 min-h-[4.75rem]">
                  {custom ? (
                    <>
                      <p className="text-2xl font-black tracking-tight sm:text-3xl">{t.plans.enterprisePrice}</p>
                      <p className={`mt-1 text-sm ${sub}`}>{t.plans.enterprisePriceNote}</p>
                    </>
                  ) : (
                    <>
                      <p className="flex flex-wrap items-baseline gap-x-1.5">
                        <span className="text-4xl font-black tracking-tight tabular-nums">
                          {currency}
                          {n(price.toLocaleString("en-US"))}
                        </span>
                        <span className={`text-sm ${sub}`}>{free ? copy.freeForever : per[shown]}</span>
                      </p>
                      {save > 0 && (
                        <span className={styles.save}>
                          {n(copy.save.replace("{percent}", String(save)))}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {/* Limits at a glance */}
                <dl className="mt-5 grid grid-cols-2 gap-2">
                  {LIMITS.map(({ key, label }) => {
                    const value = limitText(limitOf(plan, key));
                    return (
                      <div key={key} className={styles.limit}>
                        <dt className={`${styles.limitLabel} ${sub}`}>{copy[label]}</dt>
                        <dd className="mt-0.5 text-sm font-bold">{value ?? "—"}</dd>
                      </div>
                    );
                  })}
                </dl>

                <p className="mt-6 text-sm font-semibold">
                  {previous ? copy.everythingIn.replace("{plan}", nameOf(previous)) : copy.youGet}
                </p>
                <ul className="mt-3 flex-1 space-y-2.5 text-sm">
                  {added.slice(0, CARD_POINTS).map((key) => (
                    <li key={key} className="flex items-start gap-2.5">
                      <span className={styles.check}>
                        <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                      </span>
                      {copy.features[key]}
                    </li>
                  ))}
                </ul>

                <div className="mt-7">
                  {custom ? (
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.button}
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" /> {copy.talkToUs}
                    </a>
                  ) : (
                    <Link
                      href={free ? "/onboarding" : `/onboarding?plan=${plan.id}&cycle=${shown}`}
                      className={styles.button}
                    >
                      {free ? copy.startFree : copy.getPlan.replace("{plan}", plan.name)}
                    </Link>
                  )}
                  {!free && !custom && (
                    <Link href="/onboarding" className={`mt-2 block text-center text-xs font-medium underline underline-offset-4 ${sub}`}>
                      {copy.tryFree}
                    </Link>
                  )}
                </div>
              </MovingCard>
            );
          })}
          {plans.length === 0 && <p className="text-center text-muted-foreground md:col-span-2 xl:col-span-4">{t.plans.noPlans}</p>}
        </div>

        {plans.length > 0 && (
          <div className="mt-12 text-center">
            <button
              type="button"
              aria-expanded={compare}
              aria-controls="plan-compare"
              onClick={() => setCompare((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold shadow-sm transition-colors hover:bg-muted"
            >
              {compare ? copy.compareHide : copy.compareShow}
              <ChevronDown className={`h-4 w-4 transition-transform ${compare ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
          </div>
        )}

        {compare && (
          <div id="plan-compare" className="mt-8 max-h-[80vh] overflow-auto rounded-3xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[44rem] border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th scope="col" className="sticky left-0 z-30 border-b border-border bg-card px-4 py-4 text-left font-semibold">
                    {copy.compareFeature}
                  </th>
                  {plans.map((plan) => (
                    <th
                      key={plan.id}
                      scope="col"
                      className={`border-b border-border px-3 py-4 text-center ${plan.is_featured ? "bg-emerald-50 dark:bg-emerald-950" : plan.slug === "gold" ? "bg-amber-50 dark:bg-amber-950" : "bg-card"}`}
                    >
                      <span className={`block font-black ${plan.is_featured ? "text-emerald-700 dark:text-emerald-300" : plan.slug === "gold" ? "text-amber-700 dark:text-amber-300" : ""}`}>
                        {nameOf(plan)}
                      </span>
                      <span className="mt-0.5 block text-xs font-medium text-muted-foreground">{priceLine(plan)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <GroupHead title={copy.compareLimits} span={plans.length + 1} />
                {LIMITS.map(({ key, label }, row) => (
                  <tr key={key} className={row % 2 ? "bg-muted/30" : ""}>
                    <th scope="row" className="sticky left-0 z-10 bg-inherit px-4 py-3 text-left font-normal">
                      <span className="relative">{copy[label]}</span>
                    </th>
                    {plans.map((plan) => (
                      <td key={plan.id} className={`px-3 py-3 text-center font-semibold tabular-nums ${plan.is_featured ? "bg-emerald-500/5" : ""}`}>
                        {limitText(limitOf(plan, key)) ?? <Minus className="mx-auto h-4 w-4 text-muted-foreground/40" aria-label={copy.notIncluded} />}
                      </td>
                    ))}
                  </tr>
                ))}
                {MATRIX.map(({ group, keys }) => (
                  <GroupRows key={group} title={copy[group]} keys={keys} plans={plans} copy={copy} has={has} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function GroupHead({ title, span }: { title: string; span: number }) {
  return (
    <tr>
      <th colSpan={span} scope="colgroup" className="border-y border-border bg-muted px-4 py-2.5 text-left text-xs font-black uppercase tracking-widest text-muted-foreground">
        {title}
      </th>
    </tr>
  );
}

interface GroupRowsProps {
  title: string;
  keys: readonly FeatureKey[];
  plans: readonly PublicPlan[];
  copy: PlanPricingCopy;
  has: (plan: PublicPlan, key: FeatureKey) => boolean;
}

function GroupRows({ title, keys, plans, copy, has }: GroupRowsProps) {
  return (
    <>
      <GroupHead title={title} span={plans.length + 1} />
      {keys.map((key, row) => (
        <tr key={key} className={row % 2 ? "bg-muted/30" : "bg-card"}>
          <th scope="row" className="sticky left-0 z-10 bg-inherit px-4 py-3 text-left font-normal">
            {copy.features[key]}
          </th>
          {plans.map((plan) => (
            <td key={plan.id} className={`px-3 py-3 text-center ${plan.is_featured ? "bg-emerald-500/5" : ""}`}>
              {has(plan, key) ? (
                <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label={copy.included} />
                </span>
              ) : (
                <Minus className="mx-auto h-4 w-4 text-muted-foreground/30" aria-label={copy.notIncluded} />
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

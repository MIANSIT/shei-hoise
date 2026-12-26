"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Gem, Headphones, Search, ShoppingBag, Shirt, Smartphone, Sparkles, Watch } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLanguageStore } from "@/lib/store/languageStore";
import { toLocalDigits } from "@/lib/i18n/numeral";
import { SectionEyebrow } from "@/app/components/landing/SectionEyebrow";
import { HOME2_COPY } from "./home2Copy";
import styles from "./home2.module.css";

const COLORS = ["#059669", "#e11d48", "#7c3aed", "#d97706", "#0284c7", "#0f172a"] as const;
type ShopType = "clothes" | "beauty" | "gadgets";

interface MockProduct {
  en: string;
  bn: string;
  price: number;
  icon: LucideIcon;
}

const PRODUCTS: Record<ShopType, readonly MockProduct[]> = {
  clothes: [
    { en: "Cotton three-piece", bn: "কটন থ্রি-পিস", price: 1450, icon: Shirt },
    { en: "Printed kurti", bn: "প্রিন্টেড কুর্তি", price: 890, icon: Shirt },
    { en: "Silk saree", bn: "সিল্ক শাড়ি", price: 2650, icon: Sparkles },
    { en: "Hijab set", bn: "হিজাব সেট", price: 550, icon: ShoppingBag },
  ],
  beauty: [
    { en: "Vitamin C serum", bn: "ভিটামিন সি সিরাম", price: 1150, icon: Sparkles },
    { en: "Matte lipstick", bn: "ম্যাট লিপস্টিক", price: 650, icon: Gem },
    { en: "Sunscreen SPF 50", bn: "সানস্ক্রিন SPF 50", price: 980, icon: Sparkles },
    { en: "Face wash", bn: "ফেস ওয়াশ", price: 450, icon: ShoppingBag },
  ],
  gadgets: [
    { en: "Wireless earbuds", bn: "ওয়্যারলেস ইয়ারবাড", price: 1850, icon: Headphones },
    { en: "Smart watch", bn: "স্মার্ট ওয়াচ", price: 2990, icon: Watch },
    { en: "Power bank 10000", bn: "পাওয়ার ব্যাংক ১০০০০", price: 1450, icon: Smartphone },
    { en: "Phone cover", bn: "ফোন কভার", price: 350, icon: Smartphone },
  ],
};

const GROUPING = new Intl.NumberFormat("en-IN");

/** A shop link like the one the owner would get; Bangla-only names fall back. */
function slugOf(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  return slug || "your-shop";
}

/**
 * Lets a visitor type a shop name, pick a colour and what they sell, and see
 * a phone-sized storefront with those choices, then carries the name into
 * the signup form.
 */
export function StorePreview() {
  const lang = useLanguageStore((s) => s.lang);
  const copy = HOME2_COPY[lang].shop;
  const router = useRouter();

  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(COLORS[0]);
  const [type, setType] = useState<ShopType>("clothes");

  const shown = name.trim() || copy.defaultName;
  const types: { id: ShopType; label: string }[] = [
    { id: "clothes", label: copy.typeClothes },
    { id: "beauty", label: copy.typeBeauty },
    { id: "gadgets", label: copy.typeGadgets },
  ];

  const start = () => {
    const query = name.trim() ? `?store=${encodeURIComponent(name.trim().slice(0, 60))}` : "";
    router.push(`/onboarding${query}`);
  };

  return (
    <section className={`${styles.section} ${styles.shopSection}`}>
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 md:px-8 md:py-24 lg:grid-cols-2">
        <div>
          <SectionEyebrow>{copy.eyebrow}</SectionEyebrow>
          <h2 className={styles.title}>{copy.title}</h2>
          <p className={styles.sub}>{copy.sub}</p>

          <div className="mt-8 space-y-6">
            <div>
              <label htmlFor="sp-name" className={styles.label}>
                {copy.nameLabel}
              </label>
              <input
                id="sp-name"
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                placeholder={copy.namePlaceholder}
                className={styles.input}
              />
            </div>
            <div>
              <span className={styles.label}>{copy.colorLabel}</span>
              <div className="flex flex-wrap gap-3" role="radiogroup" aria-label={copy.colorLabel}>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color === c}
                    aria-label={c}
                    onClick={() => setColor(c)}
                    className={`${styles.swatch} ${color === c ? styles.swatchOn : ""}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
            <div>
              <span className={styles.label}>{copy.typeLabel}</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={copy.typeLabel}>
                {types.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={type === t.id}
                    onClick={() => setType(t.id)}
                    className={`${styles.pill} ${type === t.id ? styles.pillOn : ""}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className={styles.label}>{copy.linkLabel}</span>
              <p className={styles.linkBox}>sheihoise.com/{slugOf(shown)}</p>
              <p className={`mt-3 text-sm ${styles.muted}`}>{copy.points}</p>
            </div>
            <button type="button" onClick={start} className={styles.btnPrimary}>
              {copy.cta}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative">
          <div className={styles.phone}>
            <div aria-hidden="true" className={styles.phoneGlow} style={{ background: color }} />
            <div className={styles.screen} aria-label={shown}>
              <div className={styles.notch}>
                <span />
              </div>
              <div className={styles.shopBar}>
                <span className={styles.logo} style={{ background: color }}>
                  {shown.charAt(0).toUpperCase()}
                </span>
                <span className="truncate text-sm font-extrabold">{shown}</span>
                <ShoppingBag className="ml-auto h-4 w-4 shrink-0" style={{ color: "#64748b" }} aria-hidden="true" />
              </div>
              <div className={`${styles.searchBar} flex items-center gap-2`}>
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                {copy.search}
              </div>
              <div
                className={styles.banner}
                style={{ background: `linear-gradient(135deg, ${color}, ${color}b3)` }}
              >
                <p className="text-base font-extrabold">{copy.banner}</p>
                <p className="mt-1 text-xs opacity-90">{copy.bannerSub}</p>
              </div>
              <div className={styles.products}>
                {PRODUCTS[type].map((p) => {
                  const Icon = p.icon;
                  return (
                    <div key={p.en} className={styles.product}>
                      <div className={styles.productImg} style={{ background: `${color}1f`, color }}>
                        <Icon className="h-8 w-8" aria-hidden="true" />
                      </div>
                      <div className="p-2">
                        <p className="truncate font-semibold">{lang === "bn" ? p.bn : p.en}</p>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="font-extrabold">৳{toLocalDigits(GROUPING.format(p.price), lang)}</span>
                          <span className={styles.addBtn} style={{ background: color }}>
                            {copy.addToCart}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className={styles.orderBar} style={{ background: color }}>
                {copy.order}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

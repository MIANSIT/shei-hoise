"use client";
import { storeBase, storeLink } from "@/lib/utils/storePath";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  Wallet,
  Zap,
} from "lucide-react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { ProductImage } from "@/app/components/products/ProductImage";
import { StarRating } from "@/app/components/products/reviews/StarRating";
import { HeroSlider } from "@/app/components/storefront/HeroSlider";
import { BrandStrip } from "@/app/components/storefront/BrandStrip";
import { CustomerReviewsTeaser } from "@/app/components/storefront/CustomerReviewsTeaser";
import { WhatsAppCta } from "@/app/components/storefront/WhatsAppCta";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import useCartStore from "@/lib/store/cartStore";
import { yieldToMain } from "@/lib/utils/yieldToMain";
import { CouponDiscountType } from "@/lib/types/enums";
import type { Coupon } from "@/lib/types/coupon";
import type { Category } from "@/lib/types/category";
import type { Product, ProductVariant } from "@/lib/types/product";
import type { EnterpriseLandingProps } from "@/enterprise/types";
import { ProductCardPro, type AddToCartHandler } from "./ProductCardPro";
import { HeroRing } from "./HeroRing";
import { StickyCartBar } from "./StickyCartBar";
import { earliestSaleEnd, fill, fillNode, imageOf, isAvailable, needsProductPage, priceOf, productHref } from "./utils";

const WRAP = "mx-auto w-full max-w-7xl px-3.5 sm:px-6 lg:px-8";
/** The 3D ring needs at least this many products with photos to look like a ring. */
const RING_MIN = 4;
const RING_MAX = 6;

/**
 * Pawfect-BD's own home page (pawfectbd.com and sheihoise.com/pawfectbd).
 *
 * Same sections and data as the standard store home page, in the layout of
 * storefront-sales-concept.html: an offer-led first screen with a 3D product
 * ring, story-style categories, the store's slider in a card, a dark flash
 * sale box, one product grid with tabs, promo cards, bundles, brands,
 * reviews, WhatsApp, about, trust cards and a bottom cart bar.
 *
 * Every colour comes from the store's theme variables (primary, hover,
 * background, card), so the owner's Settings > Theme still applies. Nothing
 * here is invented: stock, prices, sale ends, ratings and coupons are the
 * store's own data, and a section with no data is left out.
 */
export function PawfectLanding({ storeSlug, data }: EnterpriseLandingProps) {
  const t = useTranslation();
  const { success, error: showError } = useSheiNotification();
  const addToCart = useCartStore((s) => s.addToCart);
  const { icon: currencyIcon, loading: currencyLoading } = useUserCurrencyIcon();
  const currency: ReactNode = currencyLoading ? "৳" : (currencyIcon ?? "৳");

  const {
    store,
    settings,
    categories,
    brands,
    bundles,
    bundleTotal,
    flashSaleProducts,
    bestSellerProducts,
    ratingSummary,
    heroSlides,
    coupons,
    promoBanners,
    featuredProducts,
    isFeaturedSection,
  } = data;
  const storeName = store.store_name ?? storeSlug.replace(/-/g, " ");
  const visibleCategories = categories.filter((c) => c.is_active && c.show_in_store !== false);

  const handleAdd: AddToCartHandler = useCallback(
    async (product: Product, variant: ProductVariant | null) => {
      if (!isAvailable(product, variant)) {
        showError(t.home.outOfStockError);
        return false;
      }
      try {
        addToCart({ productId: product.id, storeSlug, quantity: 1, variantId: variant?.id ?? null });
        await yieldToMain();
        success(`${product.name} ${t.home.addedToCart}`);
        return true;
      } catch {
        showError(t.home.failedAddToCart);
        return false;
      }
    },
    [addToCart, storeSlug, success, showError, t],
  );

  // Ring: the owner's featured products first, then best sellers, then the flash sale. Only ones with a photo.
  const ringProducts = useMemo(() => {
    const seen = new Set<string>();
    const out: Product[] = [];
    for (const p of [...featuredProducts, ...bestSellerProducts, ...flashSaleProducts]) {
      if (seen.has(p.id) || !imageOf(p)) continue;
      seen.add(p.id);
      out.push(p);
      if (out.length === RING_MAX) break;
    }
    return out;
  }, [featuredProducts, bestSellerProducts, flashSaleProducts]);

  const saleEnd = useMemo(() => earliestSaleEnd(flashSaleProducts), [flashSaleProducts]);

  return (
    <div className="min-h-screen bg-background pb-24">
      {coupons.length > 0 && <OfferBar coupons={coupons} storeSlug={storeSlug} />}

      <Hero
        storeSlug={storeSlug}
        storeName={storeName}
        tagline={store.short_description}
        logoUrl={store.logo_url}
        bannerUrl={store.banner_url}
        rating={ratingSummary}
        saleEnd={saleEnd}
        hasFlash={flashSaleProducts.length > 0}
        freeShippingThreshold={settings?.free_shipping_threshold}
        returnDays={settings?.return_policy_days}
        ringProducts={ringProducts}
        currency={currency}
        onAdd={handleAdd}
      />

      {visibleCategories.length > 0 && (
        <section className="py-5 sm:py-7">
          <div className={WRAP}>
            <StoryCategories categories={visibleCategories} storeSlug={storeSlug} />
          </div>
        </section>
      )}

      {heroSlides.length > 0 && (
        <section className="pb-6 sm:pb-8">
          <div className={WRAP}>
            {/* The store's own slides, unchanged (images, text, button positions, countdown), now in a card. */}
            <div className="overflow-hidden rounded-[20px] sm:rounded-3xl">
              <HeroSlider slides={heroSlides} storeName={storeName} storeSlug={storeSlug} />
            </div>
          </div>
        </section>
      )}

      {flashSaleProducts.length > 0 && (
        <section id="flash" className="scroll-mt-24 py-4 sm:py-6">
          <div className={WRAP}>
            <FlashBox products={flashSaleProducts} saleEnd={saleEnd} storeSlug={storeSlug} currency={currency} onAdd={handleAdd} />
          </div>
        </section>
      )}

      <PickedGrid
        storeSlug={storeSlug}
        featured={featuredProducts}
        isFeaturedSection={isFeaturedSection}
        bestSellers={bestSellerProducts}
        currency={currency}
        onAdd={handleAdd}
      />

      {promoBanners.length > 0 && (
        <section className="py-6 sm:py-8">
          <div className={WRAP}>
            <SectionHead eyebrow={t.storeLanding.offersEyebrow} title={t.storeLanding.specialOffers} />
            <PromoCards banners={promoBanners.slice(0, 2)} storeName={storeName} storeSlug={storeSlug} />
          </div>
        </section>
      )}

      {bundles.length > 0 && (
        <section className="py-6 sm:py-8">
          <div className={WRAP}>
            <SectionHead
              eyebrow={t.home.bundleEyebrow}
              title={t.home.bundleDeals}
              sub={t.storeLanding.bundleSub}
              href={`${storeBase(storeSlug)}/shop?type=bundles`}
              cta={t.home.seeAll}
              badge={bundleTotal}
            />
            <BundleBox bundles={bundles} storeSlug={storeSlug} currency={currency} onAdd={handleAdd} />
          </div>
        </section>
      )}

      {brands.length > 0 && (
        <section className="py-6 sm:py-8">
          <div className={WRAP}>
            <SectionHead
              eyebrow={t.home.browseCollection}
              title={t.home.shopByBrand}
              href={`${storeBase(storeSlug)}/shop`}
              cta={t.home.viewAll}
            />
            <BrandStrip brands={brands} storeSlug={storeSlug} />
          </div>
        </section>
      )}

      {store.id && (
        <CustomerReviewsTeaser
          storeId={store.id}
          storeSlug={storeSlug}
          averageRating={ratingSummary.average}
          totalRatings={ratingSummary.total}
        />
      )}

      <div className="pt-8 sm:pt-10">
        <WhatsAppCta phone={data.whatsappPhone} storeName={storeName} />
      </div>

      <AboutStore storeName={storeName} description={store.description} />

      <TrustCards
        freeShippingThreshold={settings?.free_shipping_threshold}
        returnDays={settings?.return_policy_days}
        currency={currency}
      />

      <StickyCartBar storeSlug={storeSlug} currency={currency} freeShippingThreshold={settings?.free_shipping_threshold} />
    </div>
  );
}

/* ───────────────────────── Offer bar ───────────────────────── */

const ROTATE_MS = 5000;

/** The store's live coupons, one at a time, with a copy button. Dark bar, like the concept's top strip. */
function OfferBar({ coupons, storeSlug }: { coupons: Coupon[]; storeSlug: string }) {
  const t = useTranslation();
  const n = useLocalNum();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const rotating = coupons.length > 1 && !reduceMotion;

  useEffect(() => {
    if (!rotating) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % coupons.length), ROTATE_MS);
    return () => clearInterval(id);
  }, [rotating, coupons.length]);

  const coupon = coupons[rotating ? index : 0];
  if (!coupon) return null;
  const value =
    coupon.discount_type === CouponDiscountType.PERCENTAGE
      ? `${n(coupon.discount_value)}%`
      : `৳${n(coupon.discount_value)}`;
  const label = coupon.title || fill(t.storeLanding.couponOff, { value });

  const copy = () => {
    navigator.clipboard?.writeText(coupon.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="bg-stone-900 text-white dark:bg-card dark:text-card-foreground">
      <div className={`${WRAP} flex min-h-10 items-center justify-center gap-2.5 py-1.5 text-[12.5px] sm:text-[13.5px]`}>
        <span className="hidden shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-primary-foreground sm:inline">
          {t.storeLanding.offer}
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <m.span
            key={coupon.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3 }}
            className="flex min-w-0 items-center gap-2"
          >
            <span className="truncate">🏷️ {label}</span>
            <span className="shrink-0 rounded-lg border-[1.5px] border-dashed border-white/50 px-2 font-bold tracking-wider">
              {coupon.code}
            </span>
            <button
              type="button"
              onClick={copy}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-stone-900"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? t.storeLanding.copied : t.storeLanding.copy}
            </button>
          </m.span>
        </AnimatePresence>
        <Link href={`${storeBase(storeSlug)}/coupons`} className="hidden shrink-0 underline underline-offset-2 opacity-80 sm:inline">
          {t.home.couponViewOffers}
        </Link>
      </div>
    </div>
  );
}

/* ───────────────────────── Hero ───────────────────────── */

interface HeroProps {
  storeSlug: string;
  storeName: string;
  tagline: string | null | undefined;
  logoUrl: string | null | undefined;
  bannerUrl: string | null | undefined;
  rating: { average: number; total: number };
  saleEnd: string | null;
  hasFlash: boolean;
  freeShippingThreshold: number | null | undefined;
  returnDays: number | null | undefined;
  ringProducts: Product[];
  currency: ReactNode;
  onAdd: AddToCartHandler;
}

/**
 * First screen: who the shop is, the sale timer when one is running, one
 * strong button, the store's real delivery and return terms, and the 3D
 * ring of products. Without enough product photos for a ring, the store
 * banner (or logo) takes that side.
 */
function Hero(props: HeroProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const { storeSlug, storeName, tagline, rating, saleEnd, hasFlash, ringProducts, currency } = props;
  const showRing = ringProducts.length >= RING_MIN;
  const visual = showRing ? (
    <HeroRing products={ringProducts} storeSlug={storeSlug} currency={currency} onAdd={props.onAdd} />
  ) : props.bannerUrl ? (
    <div className="relative aspect-4/3 overflow-hidden rounded-3xl shadow-lg">
      <Image src={props.bannerUrl} alt={`${storeName} banner`} fill priority fetchPriority="high" sizes="(max-width: 1024px) 100vw, 600px" className="object-cover" />
    </div>
  ) : props.logoUrl ? (
    <div className="relative mx-auto aspect-square w-48 overflow-hidden rounded-[2rem] shadow-lg sm:w-64">
      <Image src={props.logoUrl} alt={storeName} fill sizes="256px" className="object-cover" />
    </div>
  ) : null;

  const terms: { key: string; text: ReactNode }[] = [];
  if (props.freeShippingThreshold && props.freeShippingThreshold > 0) {
    terms.push({
      key: "free",
      text: fillNode(t.storeLanding.freeOver, { amount: <>{currency}{n(props.freeShippingThreshold.toLocaleString())}</> }),
    });
  }
  if (props.returnDays && props.returnDays > 0) {
    terms.push({ key: "returns", text: fill(t.storeLanding.returnsIn, { n: n(props.returnDays) }) });
  }
  terms.push({ key: "cod", text: t.home.trustCod });

  return (
    <section
      className="overflow-hidden"
      style={{
        background:
          "radial-gradient(900px 380px at 85% 10%, color-mix(in srgb, var(--primary) 12%, transparent), transparent), linear-gradient(180deg, var(--card), var(--background))",
      }}
    >
      <div className={`${WRAP} grid items-center gap-6 pb-6 pt-6 sm:pt-8 ${visual ? "lg:grid-cols-[1fr_1.05fr]" : "max-w-3xl text-center"}`}>
        <m.div initial={{ y: 12 }} animate={{ y: 0 }} transition={{ duration: 0.4 }}>
          {rating.total > 0 ? (
            <Link
              href={`${storeBase(storeSlug)}/reviews`}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[13px] font-bold text-primary"
            >
              <StarRating value={rating.average} size="sm" />
              {fill(t.storeLanding.ratingLine, { avg: n(rating.average.toFixed(1)), n: n(rating.total) })}
            </Link>
          ) : (
            props.logoUrl && (
              <span className="relative inline-block h-11 w-11 overflow-hidden rounded-xl shadow">
                <Image src={props.logoUrl} alt="" fill sizes="44px" className="object-cover" />
              </span>
            )
          )}
          <h1 className="mt-3.5 text-[30px] font-bold leading-tight tracking-tight sm:text-5xl lg:text-[54px]">
            <span className="bg-linear-to-r from-primary to-primary-hover bg-clip-text pb-1 text-transparent">{storeName}</span>
          </h1>
          {tagline && <p className={`mt-2.5 text-[15px] leading-relaxed text-muted-foreground sm:text-[17px] ${visual ? "max-w-[470px]" : "mx-auto max-w-xl"}`}>{tagline}</p>}
          {saleEnd && <Countdown endsAt={saleEnd} label={t.home.endsIn} className={visual ? "" : "justify-center"} />}
          <div className={`mt-5 flex flex-wrap gap-2.5 ${visual ? "" : "justify-center"}`}>
            <HoverPrefetchLink
              href={hasFlash ? "#flash" : `${storeBase(storeSlug)}/shop`}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-primary-hover px-6 font-bold text-primary-foreground shadow-[0_8px_22px_-8px_var(--primary)] transition-transform active:scale-95 sm:flex-none"
            >
              {t.storeLanding.shopNow} <ArrowRight className="h-4 w-4" />
            </HoverPrefetchLink>
            <HoverPrefetchLink
              href={`${storeBase(storeSlug)}/shop`}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] border-border bg-card px-6 font-bold text-card-foreground transition-transform active:scale-95 sm:flex-none"
            >
              <ShoppingBag className="h-4 w-4" />
              {t.home.shopAll}
            </HoverPrefetchLink>
          </div>
          <ul className={`mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-foreground/80 sm:text-sm ${visual ? "" : "justify-center"}`}>
            {terms.map((term) => (
              <li key={term.key}>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">✓</span> {term.text}
              </li>
            ))}
          </ul>
        </m.div>
        {visual && <div className="mt-2 lg:mt-0">{visual}</div>}
      </div>
    </section>
  );
}

/* ───────────────────────── Countdown ───────────────────────── */

function Countdown({ endsAt, label, className = "", dark = false }: { endsAt: string; label: string; className?: string; dark?: boolean }) {
  const t = useTranslation();
  const n = useLocalNum();
  // null until mounted so the server HTML and the first client render match.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (now === null) return null;
  const diff = Math.max(0, new Date(endsAt).getTime() - now);
  if (diff <= 0) return null;

  const total = Math.floor(diff / 1000);
  const days = Math.floor(total / 86400);
  const units: [number, string][] = [
    ...(days > 0 ? ([[days, t.home.daysLabel]] as [number, string][]) : []),
    [Math.floor((total % 86400) / 3600), t.home.hoursLabel],
    [Math.floor((total % 3600) / 60), t.home.minutesLabel],
    [total % 60, t.home.secondsLabel],
  ];
  return (
    <div className={`mt-4 flex flex-wrap items-center gap-1.5 ${className}`} aria-label={label}>
      <span className={`mr-1 text-[13.5px] ${dark ? "text-white/70" : "w-full text-muted-foreground"}`}>{label}</span>
      {units.map(([v, unit]) => (
        <span
          key={unit}
          className={`min-w-12 rounded-xl px-1 py-1 text-center sm:min-w-14 ${dark ? "bg-white text-stone-900" : "bg-stone-900 text-white dark:bg-card dark:text-card-foreground"}`}
        >
          <b className="block text-[19px] leading-tight tabular-nums sm:text-[22px]">{n(String(v).padStart(2, "0"))}</b>
          <small className="text-[11px] opacity-75">{unit}</small>
        </span>
      ))}
    </div>
  );
}

/* ───────────────────────── Section head ───────────────────────── */

interface SectionHeadProps {
  eyebrow?: string;
  title: string;
  sub?: string;
  href?: string;
  cta?: string;
  badge?: number;
}

function SectionHead({ eyebrow, title, sub, href, cta, badge }: SectionHeadProps) {
  const n = useLocalNum();
  return (
    <div className="mb-3 flex items-end justify-between gap-3 sm:mb-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
        )}
        <h2 className="flex items-center gap-2 text-[21px] font-bold tracking-tight sm:text-[26px]">
          {title}
          {badge !== undefined && badge > 0 && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{n(badge)}</span>
          )}
        </h2>
        {sub && <p className="mt-0.5 text-[13.5px] text-muted-foreground sm:text-[14.5px]">{sub}</p>}
      </div>
      {href && cta && (
        <HoverPrefetchLink href={href} className="shrink-0 text-[14.5px] font-bold text-primary">
          {cta} →
        </HoverPrefetchLink>
      )}
    </div>
  );
}

/* ───────────────────────── Categories as stories ───────────────────────── */

/** Round, story-style category circles in one sideways row, like Facebook and Instagram stories. */
function StoryCategories({ categories, storeSlug }: { categories: Category[]; storeSlug: string }) {
  return (
    <nav aria-label="Categories" className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1.5 pt-1 [scrollbar-width:none] sm:gap-4.5 [&::-webkit-scrollbar]:hidden">
      {categories.map((c, i) => (
        <HoverPrefetchLink
          key={c.id}
          href={`${storeBase(storeSlug)}/category/${encodeURIComponent(c.slug)}`}
          className="group w-17 shrink-0 text-center sm:w-20"
        >
          <span
            className="mx-auto block h-16 w-16 rounded-full p-0.75 transition-transform duration-200 group-hover:-rotate-3 group-hover:scale-105 sm:h-19 sm:w-19"
            style={{ background: "conic-gradient(var(--primary), var(--primary-hover, var(--primary)), var(--primary))" }}
          >
            <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border-[3px] border-card bg-card">
              {c.image_url ? (
                <Image
                  src={c.image_url}
                  alt=""
                  fill
                  sizes="76px"
                  {...(i < 5 ? { loading: "eager" as const, fetchPriority: "low" as const } : { loading: "lazy" as const })}
                  className="object-cover"
                />
              ) : (
                <Tag className="h-6 w-6 text-muted-foreground" />
              )}
            </span>
          </span>
          <span className="mt-1.5 line-clamp-2 block text-xs font-semibold leading-tight sm:text-[13px]">{c.name}</span>
        </HoverPrefetchLink>
      ))}
    </nav>
  );
}

/* ───────────────────────── Flash sale ───────────────────────── */

interface ProductRowProps {
  products: Product[];
  storeSlug: string;
  currency: ReactNode;
  onAdd: AddToCartHandler;
}

/** Dark box mid-page with the real sale end time, and the sale products in a sideways row. */
function FlashBox({ products, saleEnd, storeSlug, currency, onAdd }: ProductRowProps & { saleEnd: string | null }) {
  const t = useTranslation();
  return (
    <div className="rounded-[20px] bg-linear-to-br from-stone-900 to-stone-700 p-3.5 text-white sm:rounded-3xl sm:p-5">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-[21px] font-bold sm:text-[26px]">
            <Zap className="h-6 w-6 fill-amber-400 text-amber-400 motion-safe:animate-pulse" />
            {t.storeLanding.flashSale}
          </h2>
          <p className="text-[13px] text-white/70">{t.storeLanding.flashSub}</p>
        </div>
        {saleEnd && <Countdown endsAt={saleEnd} label={t.home.endsIn} className="mt-0!" dark />}
      </div>
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1.5 [scrollbar-color:#78716c_transparent] [scrollbar-width:thin]">
        {products.map((p) => (
          <div key={p.id} className="w-39 shrink-0 snap-start sm:w-50">
            <ProductCardPro product={p} storeSlug={storeSlug} currency={currency} onAdd={onAdd} compact />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── Product grid with tabs ───────────────────────── */

interface PickedGridProps {
  storeSlug: string;
  featured: Product[];
  isFeaturedSection: boolean;
  bestSellers: Product[];
  currency: ReactNode;
  onAdd: AddToCartHandler;
}

/**
 * One grid for the featured picks (or newest stock) and the best sellers,
 * switched with tabs instead of two look-alike sections. A tab with no
 * products is not shown.
 */
function PickedGrid({ storeSlug, featured, isFeaturedSection, bestSellers, currency, onAdd }: PickedGridProps) {
  const t = useTranslation();
  const tabs = [
    { key: "featured", label: isFeaturedSection ? t.home.featuredPicks : t.home.ourCollection, items: featured },
    { key: "best", label: `🔥 ${t.home.bestSellers}`, items: bestSellers },
  ].filter((tab) => tab.items.length > 0);
  const [active, setActive] = useState(tabs[0]?.key);
  const current = tabs.find((tab) => tab.key === active) ?? tabs[0];
  if (!current) return null;

  return (
    <section className="py-6 sm:py-8">
      <div className={WRAP}>
        <SectionHead
          title={t.storeLanding.pickedForYou}
          sub={isFeaturedSection ? t.home.handPicked : t.home.explore}
          href={`${storeBase(storeSlug)}/shop`}
          cta={t.home.seeAll}
        />
        {tabs.length > 1 && (
          <div role="tablist" className="mb-4 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={tab.key === current.key}
                onClick={() => setActive(tab.key)}
                className={`min-h-9.5 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-semibold transition-colors ${
                  tab.key === current.key
                    ? "border-stone-900 bg-stone-900 text-white dark:border-white dark:bg-white dark:text-stone-900"
                    : "border-border bg-card text-card-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
        <div role="tabpanel" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {current.items.map((p, i) => (
            <m.div
              key={`${current.key}-${p.id}`}
              initial={{ y: 14 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(i * 0.05, 0.3) }}
              // An odd count would leave one card alone on the last row: the first one takes a 2×2 spot instead.
              className={i === 0 && current.items.length % 2 === 1 ? "col-span-2 sm:row-span-2" : ""}
            >
              <ProductCardPro product={p} storeSlug={storeSlug} currency={currency} onAdd={onAdd} />
            </m.div>
          ))}
        </div>
        <div className="mt-7 flex justify-center sm:mt-10">
          <HoverPrefetchLink
            href={`${storeBase(storeSlug)}/shop`}
            className="group inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-border bg-card px-7 text-sm font-bold transition-colors hover:border-primary hover:text-primary"
          >
            {t.home.browseAll}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </HoverPrefetchLink>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Promo banners ───────────────────────── */

/**
 * The owner's promo banners (first two), as colour cards: text on the left,
 * the banner picture on the right. A banner with no text shows the picture alone.
 */
function PromoCards({ banners, storeName, storeSlug }: { banners: Data["promoBanners"]; storeName: string; storeSlug: string }) {
  return (
    <div className={`grid gap-3 sm:gap-4 ${banners.length === 2 ? "lg:grid-cols-2" : ""}`}>
      {banners.map((b, i) => {
        const alt = b.headline || `${storeName} – special offer ${i + 1}`;
        const hasText = !!(b.headline || b.subtext || (b.button_text && b.button_link));
        const sizes = "(max-width: 1024px) 100vw, 600px";
        if (!hasText) {
          const img = (
            <div className="relative aspect-16/9 overflow-hidden rounded-[22px]">
              <Image src={b.image_url} alt={alt} fill sizes={sizes} className="object-cover" />
            </div>
          );
          return b.button_link ? <Link key={b.id} href={storeLink(storeSlug, b.button_link)}>{img}</Link> : <div key={b.id}>{img}</div>;
        }
        return (
          <div
            key={b.id}
            className={`grid overflow-hidden rounded-[22px] text-white sm:grid-cols-[1fr_45%] ${
              i % 2 === 0 ? "bg-linear-to-r from-stone-900 to-stone-600" : "bg-linear-to-r from-primary-hover to-primary text-primary-foreground"
            }`}
          >
            <div className="order-2 flex flex-col items-start justify-center gap-1 p-5 sm:order-1 sm:p-6">
              {b.subtext && <p className="text-[13px] font-semibold uppercase tracking-wide opacity-80">{b.subtext}</p>}
              {b.headline && <h3 className="text-[19px] font-bold leading-snug sm:text-[22px]">{b.headline}</h3>}
              {b.button_text && b.button_link && (
                <Link
                  href={storeLink(storeSlug, b.button_link)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4.5 py-2.5 text-sm font-bold text-stone-900 shadow-[0_10px_26px_-10px_rgba(0,0,0,0.4)] transition-transform active:scale-95"
                >
                  {b.button_text} →
                </Link>
              )}
            </div>
            <div className="relative order-1 aspect-4/3 sm:order-2 sm:aspect-auto sm:min-h-50">
              <Image src={b.image_url} alt={alt} fill sizes={sizes} className="object-cover" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

type Data = EnterpriseLandingProps["data"];

/* ───────────────────────── Bundles ───────────────────────── */

/**
 * The first bundle as a large panel (picture, what's saved, one button),
 * the rest as cards below it.
 */
function BundleBox({ bundles, storeSlug, currency, onAdd }: Omit<ProductRowProps, "products"> & { bundles: Product[] }) {
  const t = useTranslation();
  const n = useLocalNum();
  const [lead, ...rest] = bundles;
  const [adding, setAdding] = useState(false);
  const { price, original, bundleSavings } = priceOf(lead);
  const saved = bundleSavings || (original > price ? original - price : 0);
  const href = productHref(storeSlug, lead);
  const mustOpen = needsProductPage(lead) || (lead.variants?.length ?? 0) > 1;
  const money = (v: number) => `${n(Number(v).toLocaleString())}`;

  return (
    <>
      <div className="grid items-center gap-4 rounded-[20px] border border-border bg-card p-3.5 text-card-foreground sm:rounded-3xl sm:p-5 lg:grid-cols-[1fr_300px]">
        <HoverPrefetchLink href={href} className="group flex items-center gap-4">
          <span className="relative block aspect-square w-28 shrink-0 overflow-hidden rounded-2xl bg-muted sm:w-40">
            <ProductImage src={imageOf(lead)} alt={lead.name} sizes="160px" className="object-cover transition-transform duration-300 group-hover:scale-105" />
          </span>
          <span className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
              <Tag className="h-3 w-3" />
              {t.home.bundleTag}
            </span>
            <span className="mt-2 line-clamp-3 block text-lg font-bold leading-snug sm:text-2xl">{lead.name}</span>
          </span>
        </HoverPrefetchLink>
        <div className="rounded-[18px] bg-primary/10 p-4">
          <p className="flex flex-wrap items-baseline gap-2 text-[28px] font-bold tabular-nums">
            {currency}
            {money(price)}
            {(lead.component_value ?? original) > price && (
              <s className="text-[15px] font-normal text-muted-foreground">
                {currency}
                {money(lead.component_value && lead.component_value > price ? lead.component_value : original)}
              </s>
            )}
          </p>
          {saved > 0 && (
            <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
              {fillNode(bundleSavings ? t.storeLanding.saveVs : t.storeLanding.save, { amount: <>{currency}{money(saved)}</> })}
            </p>
          )}
          {mustOpen ? (
            <HoverPrefetchLink
              href={href}
              className="mt-3 flex min-h-11.5 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-primary-hover font-bold text-primary-foreground transition-transform active:scale-95"
            >
              {t.home.viewDeal} →
            </HoverPrefetchLink>
          ) : (
            <button
              type="button"
              disabled={adding}
              onClick={async () => {
                setAdding(true);
                await onAdd(lead, lead.variants?.[0] ?? null);
                setAdding(false);
              }}
              className="mt-3 flex min-h-11.5 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-primary to-primary-hover font-bold text-primary-foreground transition-transform active:scale-95 disabled:opacity-60"
            >
              <ShoppingBag className="h-4 w-4" />
              {t.storeLanding.addToCart}
            </button>
          )}
        </div>
      </div>
      {rest.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-4 sm:grid-cols-3 sm:gap-4">
          {rest.map((b) => (
            <ProductCardPro key={b.id} product={b} storeSlug={storeSlug} currency={currency} onAdd={onAdd} />
          ))}
        </div>
      )}
    </>
  );
}

/* ───────────────────────── About ───────────────────────── */

/** The store's own description as plain server-rendered text, so search engines have real copy to read. */
function AboutStore({ storeName, description }: { storeName: string; description: string | null | undefined }) {
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const paragraphs = (description ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return null;
  const isLong = paragraphs.length > 1 || paragraphs[0].length > 300;

  return (
    <section className="py-6 sm:py-8">
      <div className={WRAP}>
        <div className="rounded-[20px] border border-border bg-card p-5 text-card-foreground sm:rounded-3xl sm:p-8">
          <h2 className="text-[21px] font-bold tracking-tight sm:text-[26px]">
            {t.home.aboutStore} {storeName}
          </h2>
          {/* Collapsed text is only hidden with CSS, so search engines still read all of it. */}
          <div id="about-store-text" className="mt-3 max-w-4xl space-y-3">
            {paragraphs.map((p, i) => (
              <p
                key={i}
                className={`text-sm leading-relaxed text-muted-foreground sm:text-[15px] ${open || !isLong ? "" : i === 0 ? "line-clamp-3" : "hidden"}`}
              >
                {p}
              </p>
            ))}
          </div>
          {isLong && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="about-store-text"
              className="mt-3 text-sm font-bold text-primary underline underline-offset-4"
            >
              {open ? t.home.aboutReadLess : t.home.aboutReadMore}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── Trust ───────────────────────── */

/**
 * Four trust cards. Delivery and returns use the store's own settings when
 * set (same rules as the standard home page); the others are true for every store.
 */
function TrustCards({
  freeShippingThreshold,
  returnDays,
  currency,
}: {
  freeShippingThreshold: number | null | undefined;
  returnDays: number | null | undefined;
  currency: ReactNode;
}) {
  const t = useTranslation();
  const n = useLocalNum();
  const items: { icon: ReactNode; title: string; sub: ReactNode }[] = [
    freeShippingThreshold && freeShippingThreshold > 0
      ? { icon: <Truck />, title: t.product.freeDelivery, sub: <>{t.product.ordersOver} {currency}{n(freeShippingThreshold)}</> }
      : { icon: <Truck />, title: t.home.trustFastDelivery, sub: t.home.trustNationwide },
    returnDays && returnDays > 0
      ? { icon: <RefreshCw />, title: t.product.easyReturns, sub: `${t.product.within} ${n(returnDays)} ${returnDays > 1 ? t.product.days : t.product.day}` }
      : returnDays === 0
        ? { icon: <RefreshCw />, title: t.product.noReturns, sub: t.product.allSalesFinal }
        : { icon: <Wallet />, title: t.home.trustCod, sub: t.home.trustPayOnArrival },
    { icon: <BadgeCheck />, title: t.home.trustGenuine, sub: t.home.trustQualityChecked },
    { icon: <ShieldCheck />, title: t.product.securePayment, sub: t.product.hundredProtected },
  ];
  return (
    <section className="py-6 sm:py-8">
      <div className={`${WRAP} grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4`}>
        {items.map((item, i) => (
          <div
            key={i}
            className="flex flex-col items-start gap-1 rounded-2xl border border-border bg-card p-3 text-[12.5px] leading-snug text-muted-foreground sm:flex-row sm:items-center sm:gap-3 sm:p-3.5 sm:text-[13.5px]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&>svg]:h-5 [&>svg]:w-5">
              {item.icon}
            </span>
            <span>
              <b className="block text-sm text-card-foreground sm:text-[15px]">{item.title}</b>
              {item.sub}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

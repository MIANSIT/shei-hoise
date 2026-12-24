"use client";
import { storeBase } from "@/lib/utils/storePath";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import Image from "next/image";
import { m } from "framer-motion";
import { ProductImage } from "@/app/components/products/ProductImage";
import { ShoppingBag, ArrowRight, Loader2, Sparkles, Tag, Truck, RefreshCw, ShieldCheck, Wallet, BadgeCheck, Eye, Zap, ChevronLeft, ChevronRight } from "lucide-react";
import { HeroSlider } from "@/app/components/storefront/HeroSlider";
import { CouponStrip } from "@/app/components/storefront/CouponStrip";
import { CustomerReviewsTeaser } from "@/app/components/storefront/CustomerReviewsTeaser";
import { WhatsAppCta } from "@/app/components/storefront/WhatsAppCta";
import { PromoBannerSplit } from "@/app/components/storefront/PromoBannerSplit";
import { StarRating } from "@/app/components/products/reviews/StarRating";
import { Product } from "@/lib/types/product";
import { BrandStrip } from "@/app/components/storefront/BrandStrip";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import useCartStore from "@/lib/store/cartStore";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { AddToCartType } from "@/lib/schema/checkoutSchema";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { StoreHomeData } from "@/lib/queries/storefront/getStoreHomeData";
import type { Category } from "@/lib/types/category";
import { useScrollEdgeHints } from "@/lib/hook/useScrollEdgeHints";

interface StoreHomeClientProps {
  storeSlug: string;
  data: StoreHomeData;
}

export default function StoreHomeClient({ storeSlug: store_slug, data }: StoreHomeClientProps) {
  const { success, error: showError } = useSheiNotification();
  const addToCart = useCartStore((s) => s.addToCart);
  const t = useTranslation();
  const n = useLocalNum();

  const { icon: currencyIcon, loading: currencyLoading } = useUserCurrencyIcon();
  const curr = currencyLoading ? "৳" : (currencyIcon ?? "৳");

  const {
    store: storeData,
    settings: storeSettings,
    categories,
    brands,
    bundles,
    bundleTotal,
    flashSaleProducts,
    bestSellerProducts,
    ratingSummary: storeRatingSummary,
    heroSlides,
    coupons: storefrontCoupons,
    promoBanners,
    featuredProducts,
    isFeaturedSection,
  } = data;
  const [loadingProductId, setLoadingProductId] = useState<string | null>(null);

  const isProductInStock = (product: Product): boolean => {
    if (product.variants && product.variants.length > 0) {
      return product.variants.some((v) => {
        const inv = v.product_inventory?.[0];
        if (inv && inv.quantity_available > 0) return true;
        return (v.stock?.quantity_available ?? 0) > 0;
      });
    }
    const inv = product.product_inventory?.[0];
    if (inv && inv.quantity_available > 0) return true;
    return (product.stock?.quantity_available ?? 0) > 0;
  };

  const handleAddToCart = async (product: Product) => {
    if (!isProductInStock(product)) { showError(t.home.outOfStockError); return; }
    setLoadingProductId(product.id);
    try {
      const variant = product.variants?.[0];
      const cartProduct: AddToCartType = {
        productId: product.id,
        storeSlug: store_slug,
        quantity: 1,
        variantId: variant?.id || null,
      };
      addToCart(cartProduct);
      success(`${product.name} ${t.home.addedToCart}`);
    } catch (err) {
      console.error(err);
      showError(t.home.failedAddToCart);
    } finally {
      setLoadingProductId(null);
    }
  };

  // Kept in its original case (alt text, headings); the visual all-caps look is CSS.
  const storeName = storeData.store_name ?? store_slug.replace(/-/g, " ");
  const aboutParagraphs = (storeData.description ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const [aboutExpanded, setAboutExpanded] = useState(false);
  // Short descriptions fit in the three-line preview, so they get no toggle.
  const aboutIsLong = aboutParagraphs.length > 1 || (aboutParagraphs[0]?.length ?? 0) > 300;
  const hasBanner = !!storeData.banner_url;

  const showFreeDelivery =
    !!storeSettings?.free_shipping_threshold && storeSettings.free_shipping_threshold > 0;
  const showEasyReturns =
    !!storeSettings?.return_policy_days && storeSettings.return_policy_days > 0;
  // Only treat it as a deliberate "no returns" policy when the store has
  // explicitly set 0 — an unconfigured (null) field just means the store
  // hasn't filled this in yet, not that returns are refused.
  const showNoReturn = storeSettings?.return_policy_days === 0;

  return (
    <div className="min-h-screen bg-background">

      {storefrontCoupons.length > 0 && <CouponStrip coupons={storefrontCoupons} storeSlug={store_slug} />}

      {/* ══════════════════════════════════════════
          HERO — admin-managed slide carousel takes over whenever the store
          has at least one active slide; otherwise fall back to the identity
          banner/no-banner hero below exactly as before.
      ══════════════════════════════════════════ */}
      {/* The slider's headlines are marketing copy that changes per slide, so
          the page's single H1 (the store's name) lives here, visually hidden. */}
      {heroSlides.length > 0 && (
        <h1 className="sr-only">
          {storeName}
          {storeData.short_description ? ` – ${storeData.short_description}` : ""}
        </h1>
      )}
      {heroSlides.length > 0 && <HeroSlider slides={heroSlides} storeName={storeName} storeSlug={store_slug} />}

      {heroSlides.length === 0 && (
      <>
      <section className="relative w-full">
        {hasBanner && (
          /* Mobile: fixed h-40 | Tablet sm: h-52 | Desktop md+: true 16:4 via aspectRatio */
          <div
            className="relative w-full h-40 sm:h-52 md:h-auto overflow-hidden"
            style={{ aspectRatio: '4 / 1' } as React.CSSProperties}
          >
            <Image
              src={storeData.banner_url!}
              alt={`${storeName} banner`}
              fill
              priority
              fetchPriority="high"
              className="object-cover object-center"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-linear-to-b from-black/10 via-black/5 to-black/70" />
            <div className="absolute inset-0 bg-linear-to-r from-black/20 via-transparent to-black/20" />
          </div>
        )}

        {hasBanner && (
          <div className="absolute bottom-0 inset-x-0">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-3 sm:pb-6 flex items-end justify-between gap-4">
              <m.div
                initial={{ y: 14 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className="flex items-center gap-2 sm:gap-3.5 min-w-0 flex-1"
              >
                {storeData.logo_url && (
                  <div className="shrink-0 w-9 h-9 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl overflow-hidden shadow-xl">
                    <Image src={storeData.logo_url} alt={storeName} width={56} height={56} className="object-cover w-full h-full" />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-2xl font-black tracking-widest leading-none text-white drop-shadow-md truncate uppercase">
                    {storeName}
                  </h1>
                  {storeRatingSummary.total > 0 && (
                    <StoreRatingBadge
                      store_slug={store_slug}
                      average={storeRatingSummary.average}
                      total={storeRatingSummary.total}
                      className="mt-1 sm:mt-1.5"
                    />
                  )}
                  {storeData.short_description && (
                    <p className="mt-0.5 sm:mt-1.5 text-[11px] sm:text-sm text-white/80 truncate sm:whitespace-normal sm:line-clamp-2 font-normal leading-snug drop-shadow-sm max-w-xs sm:max-w-md md:max-w-xl">
                      {storeData.short_description}
                    </p>
                  )}
                </div>
              </m.div>

              <m.div
                initial={{ y: 10 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.45, delay: 0.1 }}
                className="shrink-0"
              >
                <HoverPrefetchLink
                  href={`${storeBase(store_slug)}/shop`}
                  className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-1.5 sm:py-2.5 rounded-full font-bold text-xs sm:text-sm bg-white text-stone-900 shadow-lg hover:bg-stone-50 dark:bg-gray-900/90 dark:text-white dark:backdrop-blur-sm dark:hover:bg-gray-800 active:scale-95 transition-all duration-200"
                >
                  <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span className="hidden sm:inline">{t.home.shopAll}</span>
                  <span className="sm:hidden">{t.home.shop}</span>
                </HoverPrefetchLink>
              </m.div>
            </div>
          </div>
        )}
      </section>

      {/* ══════════════════════════════════════════
          NO-BANNER HERO — landing-page style: centered
          identity, soft ambient color blobs, full description
      ══════════════════════════════════════════ */}
      {!hasBanner && (
        <div className="relative overflow-hidden bg-white dark:bg-gray-950">
          {/* Ambient decoration — subtle, not a solid color block */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-emerald-100/50 dark:bg-emerald-500/10 blur-3xl" />
            <div className="absolute -top-16 -right-16 h-64 w-64 rounded-full bg-amber-100/40 dark:bg-amber-500/10 blur-3xl" />
          </div>

          <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20 lg:py-24 flex flex-col items-center text-center">
            <m.div
              initial={{ y: 10 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.4 }}
            >
              {storeData.logo_url ? (
                <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-stone-100 dark:border-gray-800 shadow-lg">
                  <Image src={storeData.logo_url} alt={storeName} width={80} height={80} className="object-cover w-full h-full" />
                </div>
              ) : (
                <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-stone-100 dark:bg-gray-800 flex items-center justify-center">
                  <ShoppingBag className="h-7 w-7 sm:h-8 sm:w-8 text-stone-400" />
                </div>
              )}
            </m.div>

            {/* Name and description are this hero's LCP candidates: slide only,
                no fade — opacity 0 in the server HTML hides them from LCP until
                hydration finishes. */}
            <m.h1
              initial={{ y: 12 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.42, delay: 0.06 }}
              className="mt-5 sm:mt-7 text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.05] text-stone-900 dark:text-white uppercase"
            >
              {storeName}
            </m.h1>

            {storeRatingSummary.total > 0 && (
              <StoreRatingBadge
                store_slug={store_slug}
                average={storeRatingSummary.average}
                total={storeRatingSummary.total}
                className="mt-3 justify-center"
              />
            )}

            {(storeData.description || storeData.short_description) && (
              <m.p
                initial={{ y: 12 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.42, delay: 0.12 }}
                className="mt-3 sm:mt-4 text-sm sm:text-base text-stone-500 dark:text-gray-400 leading-relaxed max-w-xl"
              >
                {storeData.description || storeData.short_description}
              </m.p>
            )}

            <m.div
              initial={{ y: 12 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.42, delay: 0.18 }}
              className="mt-7 sm:mt-9"
            >
              <HoverPrefetchLink
                href={`${storeBase(store_slug)}/shop`}
                className="inline-flex items-center gap-2 px-6 sm:px-8 py-3 sm:py-3.5 rounded-full font-bold text-sm sm:text-base bg-primary text-primary-foreground shadow-lg hover:bg-primary-hover active:scale-95 transition-all duration-200"
              >
                <ShoppingBag className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                {t.home.shopAll}
              </HoverPrefetchLink>
            </m.div>
          </div>
        </div>
      )}
      </>
      )}

      {/* ══════════════════════════════════════════
          SHOP BY CATEGORY — circular avatars, one row always (never wraps
          to a 2nd/3rd line, on any screen size) — a horizontally scrollable
          strip with arrow nav once there are more than fit on screen. Leads
          right after the trust strip so browsing-by-category is the first
          choice a visitor makes, before any product listing.
      ══════════════════════════════════════════ */}
      {categories.some((c) => c.is_active && c.show_in_store !== false) && (
        <section className="pt-6 sm:pt-10 pb-6 sm:pb-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader
              eyebrow={t.home.browseCollection}
              title={t.home.shopByCategory}
              href={`${storeBase(store_slug)}/shop`}
              ctaLabel={t.home.viewAll}
            />

            {/* Inactive categories, and ones kept for the shop's own use (e.g. grouping products for member discounts), stay off the storefront. */}
            <CategoryScrollRow
              categories={categories.filter((c) => c.is_active && c.show_in_store !== false)}
              store_slug={store_slug}
            />
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════
          FLASH SALE — time-boxed discounts (discounted_price +
          sale_starts_at/sale_ends_at set on a product in Add Product).
          Leads before bundles/featured: urgency sells first.
      ══════════════════════════════════════════ */}
      {flashSaleProducts.length > 0 && (
        <section className="py-8 sm:py-12 bg-primary/5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <FlashSaleHeader products={flashSaleProducts} />

            <AdaptiveProductGrid
              count={flashSaleProducts.length}
              maxCols={4}
              fluidClassName="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4"
            >
              {flashSaleProducts.map((product, i) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  store_slug={store_slug}
                  onAddToCart={handleAddToCart}
                  loadingProductId={loadingProductId}
                  isProductInStock={isProductInStock}
                  className=""
                  imageClassName="aspect-square"
                  isHero={false}
                  index={i}
                  currencyIcon={curr}
                />
              ))}
            </AdaptiveProductGrid>
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════
          BUNDLES & COMBOS — follows categories/brands so every
          section in the first screenful is server-rendered and visible. Independent of the Featured
          flag below, distinguished by an accent badge rather
          than a background color swap.
      ══════════════════════════════════════════ */}
      {bundles.length > 0 && (
        <section className="pt-6 sm:pt-8 pb-8 sm:pb-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader
              eyebrow={t.home.bundleEyebrow}
              title={t.home.bundleDeals}
              href={`${storeBase(store_slug)}/shop?type=bundles`}
              ctaLabel={t.home.seeAll}
              badge={
                <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/40 text-[10px] sm:text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  <Tag className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  {bundleTotal}
                </span>
              }
            />

            {bundles.length === 1 ? (
              <WideDealCard
                product={bundles[0]}
                store_slug={store_slug}
                onAddToCart={handleAddToCart}
                loadingProductId={loadingProductId}
                isProductInStock={isProductInStock}
                currencyIcon={curr}
              />
            ) : (
            <AdaptiveProductGrid
              count={bundles.length}
              maxCols={4}
              fluidClassName="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4"
            >
              {bundles.map((bundle, i) => (
                <ProductCard
                  key={bundle.id}
                  product={bundle}
                  store_slug={store_slug}
                  onAddToCart={handleAddToCart}
                  loadingProductId={loadingProductId}
                  isProductInStock={isProductInStock}
                  className=""
                  imageClassName="aspect-square"
                  isHero={false}
                  index={i}
                  currencyIcon={curr}
                />
              ))}
            </AdaptiveProductGrid>
            )}
          </div>
        </section>
      )}

      <PromoBannerSplit banners={promoBanners} storeName={storeName} storeSlug={store_slug} />

      {/* ══════════════════════════════════════════
          BEST SELLERS — top sellers of the last 90 days. Absent for a store
          without enough sales, rather than shown half-empty.
      ══════════════════════════════════════════ */}
      {bestSellerProducts.length > 0 && (
        <section className="py-8 sm:py-12 [content-visibility:auto] [contain-intrinsic-size:auto_none_auto_700px]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader
              eyebrow={t.home.bestSellersEyebrow}
              title={t.home.bestSellers}
              href={`${storeBase(store_slug)}/shop`}
              ctaLabel={t.home.seeAll}
            />

            <AdaptiveProductGrid
              count={bestSellerProducts.length}
              maxCols={4}
              fluidClassName="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4"
            >
              {bestSellerProducts.map((product, i) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  store_slug={store_slug}
                  onAddToCart={handleAddToCart}
                  loadingProductId={loadingProductId}
                  isProductInStock={isProductInStock}
                  className=""
                  imageClassName="aspect-square"
                  isHero={false}
                  index={i}
                  currencyIcon={curr}
                />
              ))}
            </AdaptiveProductGrid>
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════
          FEATURED PRODUCTS — bento grid on all screens
      ══════════════════════════════════════════ */}
      {/* Below the fold once bundles or a flash sale precede it: skip its layout
          and paint until it nears the viewport. Kept rendering normally when
          it could be in the first screen. */}
      <section
        className={`pt-6 sm:pt-8 pb-10 sm:pb-12 ${
          bundles.length > 0 || flashSaleProducts.length > 0
            ? "[content-visibility:auto] [contain-intrinsic-size:auto_none_auto_1100px]"
            : ""
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <SectionHeader
            eyebrow={isFeaturedSection ? t.home.handPicked : t.home.explore}
            title={isFeaturedSection ? t.home.featuredPicks : t.home.ourCollection}
            href={`${storeBase(store_slug)}/shop`}
            ctaLabel={t.home.seeAll}
            badge={
              isFeaturedSection ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/40 text-[10px] sm:text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  <Sparkles className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  {featuredProducts.length}
                </span>
              ) : undefined
            }
          />

          {/* Bento grid — 2 cols mobile, 4 cols desktop */}
          {featuredProducts.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 auto-rows-auto">
              {featuredProducts[0] && (
                <ProductCard
                  product={featuredProducts[0]}
                  store_slug={store_slug}
                  onAddToCart={handleAddToCart}
                  loadingProductId={loadingProductId}
                  isProductInStock={isProductInStock}
                  className="sm:col-span-2 sm:row-span-2"
                  imageClassName="aspect-3/4 sm:h-full sm:min-h-120"
                  isHero
                  index={0}
                  currencyIcon={curr}
                />
              )}
              {featuredProducts.slice(1).map((product, i) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  store_slug={store_slug}
                  onAddToCart={handleAddToCart}
                  loadingProductId={loadingProductId}
                  isProductInStock={isProductInStock}
                  className=""
                  imageClassName="aspect-square"
                  isHero={false}
                  index={i + 1}
                  currencyIcon={curr}
                />
              ))}
            </div>
          )}

          {/* Bottom CTA */}
          {featuredProducts.length > 0 && (
            <m.div
                            className="mt-8 sm:mt-14 flex flex-col items-center gap-3"
            >
              <p className="hidden sm:block text-xs text-stone-400 dark:text-gray-600 tracking-wide">
                {[t.home.showingPrefix, n(featuredProducts.length) + t.home.showingSuffix].filter(s => s.trim()).join(" ")}
              </p>
              <HoverPrefetchLink
                href={`${storeBase(store_slug)}/shop`}
                className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full border-2 border-border text-muted-foreground font-bold text-sm hover:border-primary-hover hover:bg-primary-hover hover:text-primary-foreground active:scale-95 transition-all duration-200 group"
              >
                {t.home.browseAll}
                <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform duration-200" />
              </HoverPrefetchLink>
            </m.div>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════
          SHOP BY BRAND — logo cards, only for stores whose plan has brands
          and who have added at least one active brand.
      ══════════════════════════════════════════ */}
      {brands.length > 0 && (
        <section className="py-8 sm:py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader
              eyebrow={t.home.browseCollection}
              title={t.home.shopByBrand}
              href={`${storeBase(store_slug)}/shop`}
              ctaLabel={t.home.viewAll}
            />

            <BrandStrip brands={brands} storeSlug={store_slug} />
          </div>
        </section>
      )}

      {storeData.id && <CustomerReviewsTeaser
          storeId={storeData.id}
          storeSlug={store_slug}
          averageRating={storeRatingSummary.average}
          totalRatings={storeRatingSummary.total}
        />}

      <WhatsAppCta phone={data.whatsappPhone} storeName={storeName} />

      {/* Plain, server-rendered text from the store's own description — gives
          search engines real copy to read on a page that is otherwise only
          product grids and images. Skipped when the store has no description. */}
      {aboutParagraphs.length > 0 && (
        <section className="pb-10 sm:pb-12 [content-visibility:auto] [contain-intrinsic-size:auto_none_auto_260px]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-2xl border border-stone-200/70 dark:border-gray-800 bg-white dark:bg-gray-900/60 p-5 sm:p-8">
              <h2 className="text-lg sm:text-2xl font-black text-stone-900 dark:text-white tracking-tight leading-tight">
                {t.home.aboutStore} {storeName}
              </h2>
              <div className="mt-3 max-w-4xl">
                {/* Collapsed text is only hidden with CSS, so search engines still read all of it. */}
                <div id="about-store-text" className="space-y-3">
                  {aboutParagraphs.map((paragraph, i) => (
                    <p
                      key={i}
                      className={`text-sm sm:text-[15px] text-stone-500 dark:text-gray-400 leading-relaxed ${
                        aboutExpanded || !aboutIsLong ? "" : i === 0 ? "line-clamp-3" : "hidden"
                      }`}
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
                {aboutIsLong && (
                  <button
                    type="button"
                    onClick={() => setAboutExpanded((open) => !open)}
                    aria-expanded={aboutExpanded}
                    aria-controls="about-store-text"
                    className="mt-3 text-sm font-bold text-stone-900 dark:text-white underline underline-offset-4"
                  >
                    {aboutExpanded ? t.home.aboutReadLess : t.home.aboutReadMore}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Value props sit at the end of the page, after the shopping content. */}
      <TrustStrip
        showFreeDelivery={showFreeDelivery}
        showEasyReturns={showEasyReturns}
        showNoReturn={showNoReturn}
        freeShippingThreshold={storeSettings?.free_shipping_threshold}
        returnPolicyDays={storeSettings?.return_policy_days}
        currency={curr}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   STORE RATING BADGE — compact trust signal in the hero, linking to
   the dedicated store reviews page. A solid near-white pill rather
   than a translucent one so it reads equally well over the dark
   banner-image overlay and over the plain light no-banner hero.
───────────────────────────────────────────────────────── */
function StoreRatingBadge({
  store_slug,
  average,
  total,
  className = "",
}: {
  store_slug: string;
  average: number;
  total: number;
  className?: string;
}) {
  const n = useLocalNum();
  return (
    <Link
      href={`${storeBase(store_slug)}/reviews`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/96 dark:bg-gray-900/90 backdrop-blur-sm shadow-sm text-stone-900 dark:text-white hover:bg-white dark:hover:bg-gray-800 active:scale-95 transition-all duration-150 ${className}`}
    >
      <StarRating value={average} size="sm" />
      <span className="text-[11px] sm:text-xs font-bold">{average.toFixed(1)}</span>
      <span className="text-[10px] sm:text-[11px] text-stone-400 dark:text-gray-500 font-medium">
        ({n(total)})
      </span>
    </Link>
  );
}

/* ─────────────────────────────────────────────────────────
   FLASH SALE HEADER — a hot banner instead of the neutral
   SectionHeader, plus a live countdown to the soonest-expiring
   deal currently shown, so the "flash" reads as urgency.
───────────────────────────────────────────────────────── */
function FlashSaleHeader({ products }: { products: Product[] }) {
  const earliestEnd = products.reduce<string | null>((earliest, p) => {
    if (!p.sale_ends_at) return earliest;
    if (!earliest || new Date(p.sale_ends_at) < new Date(earliest)) return p.sale_ends_at;
    return earliest;
  }, null);

  return (
    <m.div
      initial={{ y: 10 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex items-center justify-between gap-3 mb-5 sm:mb-9 rounded-2xl bg-linear-to-r from-primary to-primary-hover px-4 sm:px-6 py-3.5 sm:py-4.5 text-primary-foreground shadow-md"
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <Zap className="h-5 w-5 sm:h-6 sm:w-6 fill-current shrink-0" />
        <div className="min-w-0">
          <h2 className="text-base sm:text-xl font-black tracking-tight leading-none">Flash Sale</h2>
          <p className="hidden sm:block text-xs text-primary-foreground/80 mt-1">
            Limited-time prices — grab them before they&apos;re gone
          </p>
        </div>
      </div>
      {earliestEnd && <FlashSaleCountdown endsAt={earliestEnd} />}
    </m.div>
  );
}

function FlashSaleCountdown({ endsAt }: { endsAt: string }) {
  const t = useTranslation();
  const n = useLocalNum();
  // null until mounted so the server HTML and first client render match.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (now === null) return null;
  const diff = Math.max(0, new Date(endsAt).getTime() - now);
  if (diff <= 0) return null;

  const pad = (v: number) => n(String(v).padStart(2, "0"));
  const DAY_MS = 1000 * 60 * 60 * 24;
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  const chip = "px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md bg-primary-foreground/20";

  return (
    <div className="flex items-center gap-1 font-mono text-xs sm:text-sm font-bold shrink-0" aria-label="Time left in this flash sale">
      {days > 0 && (
        <>
          <span className={chip}>{n(days)}{t.home.daysShort}</span>
          <span>:</span>
        </>
      )}
      <span className={chip}>{pad(hours)}</span>
      <span>:</span>
      <span className={chip}>{pad(minutes)}</span>
      <span>:</span>
      <span className={chip}>{pad(seconds)}</span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   SECTION HEADER — eyebrow + title + optional badge + CTA link,
   the one repeated pattern every homepage section shares. Kept as a
   single component so sections read as one consistent design system
   instead of independently-styled blocks.
───────────────────────────────────────────────────────── */
interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  href: string;
  ctaLabel: string;
  badge?: React.ReactNode;
}

function SectionHeader({ eyebrow, title, href, ctaLabel, badge }: SectionHeaderProps) {
  return (
    <m.div
      initial={{ y: 10 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex items-center justify-between mb-5 sm:mb-9"
    >
      <div>
        <p className="text-[10px] font-extrabold uppercase tracking-[0.28em] text-stone-400 dark:text-gray-500 mb-1 sm:mb-1.5">
          {eyebrow}
        </p>
        <div className="flex items-center gap-2 sm:gap-2.5">
          <h2 className="text-lg sm:text-[1.75rem] font-black text-stone-900 dark:text-white tracking-tight leading-none">
            {title}
          </h2>
          {badge}
        </div>
      </div>
      <HoverPrefetchLink
        href={href}
        className="group inline-flex items-center gap-1 sm:gap-1.5 text-xs sm:text-sm font-semibold text-stone-400 hover:text-stone-900 dark:hover:text-white transition-colors duration-200"
      >
        {ctaLabel}
        <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 group-hover:translate-x-0.5 transition-transform duration-200" />
      </HoverPrefetchLink>
    </m.div>
  );
}

/* ─────────────────────────────────────────────────────────
   WIDE DEAL CARD — a lone bundle gets a full-width horizontal card
   (image left, details right) instead of one small card in a row
   that is otherwise empty.
───────────────────────────────────────────────────────── */
interface WideDealCardProps {
  product: Product;
  store_slug: string;
  onAddToCart: (p: Product) => void;
  loadingProductId: string | null;
  isProductInStock: (p: Product) => boolean;
  currencyIcon: React.ReactNode;
}

function WideDealCard({
  product,
  store_slug,
  onAddToCart,
  loadingProductId,
  isProductInStock,
  currencyIcon,
}: WideDealCardProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const inStock = isProductInStock(product);
  const imageUrl = product.images?.[0] ?? product.primary_image?.image_url ?? null;
  const href = `${storeBase(store_slug)}/product/${product.slug}`;

  const needsConfiguration =
    (product.variants?.length ?? 0) > 0 ||
    (product.product_type === "bundle" && product.bundle_has_options === true);
  const firstVariant = product.variants?.[0];
  const originalPrice = firstVariant?.base_price ?? product.base_price;
  const price =
    firstVariant?.discounted_price && firstVariant.discounted_price > 0
      ? firstVariant.discounted_price
      : (firstVariant?.base_price ?? product.discounted_price ?? product.base_price);
  const hasDiscount = originalPrice > price;
  const bundleSavings =
    product.product_type === "bundle" && (product.component_value ?? 0) > price
      ? product.component_value! - price
      : 0;
  // No recipe saving, but the bundle's own crossed-out price is higher: still say how much is saved.
  const listSavings =
    product.product_type === "bundle" && bundleSavings === 0 && hasDiscount ? originalPrice - price : 0;

  const buttonClass =
    "mt-3 inline-flex w-fit items-center gap-2 px-6 py-3 rounded-full bg-primary text-primary-foreground text-sm font-bold shadow-sm hover:bg-primary-hover active:scale-95 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <m.article
      initial={{ y: 14 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.38 }}
      className="group flex flex-col sm:flex-row rounded-2xl overflow-hidden bg-card border border-border shadow-sm hover:shadow-lg transition-shadow duration-300"
    >
      <HoverPrefetchLink
        href={href}
        className="relative block shrink-0 aspect-4/3 sm:aspect-auto sm:w-2/5 sm:min-h-64 bg-muted overflow-hidden"
      >
        <ProductImage
          src={imageUrl}
          alt={product.name}
          className="object-cover group-hover:scale-[1.04] transition-transform duration-500 ease-out"
          sizes="(max-width: 640px) 100vw, 480px"
        />
      </HoverPrefetchLink>

      <div className="flex flex-1 flex-col justify-center p-5 sm:p-8">
        <span className="inline-flex w-fit items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-bold">
          <Tag className="h-3 w-3" />
          {t.home.bundleTag}
        </span>
        <HoverPrefetchLink href={href}>
          <h3 className="mt-3 text-xl sm:text-2xl font-black tracking-tight text-foreground leading-snug line-clamp-3">
            {product.name}
          </h3>
        </HoverPrefetchLink>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-black text-foreground">
            {currencyIcon}{n(Number(price).toLocaleString())}
          </span>
          {hasDiscount && (
            <span className="text-sm text-muted-foreground line-through">
              {currencyIcon}{n(Number(originalPrice).toLocaleString())}
            </span>
          )}
        </div>
        {(bundleSavings > 0 || listSavings > 0) && (
          <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400">
            {t.home.save} {currencyIcon}{n(Number(bundleSavings || listSavings).toLocaleString())}
            {bundleSavings > 0 ? ` ${t.home.vsSeparately}` : ""}
          </p>
        )}

        {needsConfiguration ? (
          <HoverPrefetchLink href={href} className={buttonClass}>
            <Eye className="h-4 w-4" />
            {t.home.viewDeal}
          </HoverPrefetchLink>
        ) : (
          <button
            type="button"
            onClick={() => onAddToCart(product)}
            disabled={!inStock || loadingProductId === product.id}
            className={buttonClass}
          >
            {loadingProductId === product.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShoppingBag className="h-4 w-4" />
            )}
            {inStock ? t.home.quickAdd : t.home.outOfStock}
          </button>
        )}
      </div>
    </m.article>
  );
}

/*
  ADAPTIVE PRODUCT GRID — the equal-card grids below (flash sale, bundles,
  categories) are fluid N-column grids sized to fill the full container width,
  which looks fine once a store has enough items to fill a row but leaves an
  awkward, mostly-empty row when it doesn't (e.g. one bundle in a 4-column
  grid). When there are at least `maxCols` items, this renders the exact same
  fluid grid as before (zero visual change for well-stocked stores). Below
  that count, it switches to an explicit `repeat(count, minmax(0, cardMax))`
  template sized to fit-content (only as many tracks as there are cards, each
  capped at a normal card width instead of stretching) and left-aligns that
  now-narrower block, same edge as every other section's heading/content on
  the page, instead of floating it in the middle of the row.
*/
function AdaptiveProductGrid({
  count,
  maxCols,
  fluidClassName,
  cardMaxPx = 280,
  children,
}: {
  count: number;
  maxCols: number;
  fluidClassName: string;
  cardMaxPx?: number;
  children: React.ReactNode;
}) {
  if (count >= maxCols) {
    return <div className={fluidClassName}>{children}</div>;
  }
  return (
    <div
      className="grid gap-3 sm:gap-4 w-fit max-w-full"
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, ${cardMaxPx}px))` }}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   TRUST STRIP — compact value-prop row at the bottom of the page.
   Always renders a full, balanced set of four badges — delivery,
   returns/payment, quality, and security — instead of shrinking
   to whatever a store happened to configure. Store-specific
   settings (free shipping threshold, return window) upgrade the
   generic copy into something concrete when they're set; when
   they aren't, a universal fallback fills the slot instead of
   leaving a sparse, half-empty strip.
───────────────────────────────────────────────────────── */
interface TrustStripProps {
  showFreeDelivery: boolean;
  showEasyReturns: boolean;
  showNoReturn: boolean;
  freeShippingThreshold?: number | null;
  returnPolicyDays?: number | null;
  currency: React.ReactNode;
}

function TrustStrip({
  showFreeDelivery,
  showEasyReturns,
  showNoReturn,
  freeShippingThreshold,
  returnPolicyDays,
  currency,
}: TrustStripProps) {
  const t = useTranslation();
  const n = useLocalNum();

  const items: { icon: React.ReactNode; title: string; sub: string }[] = [];

  // Slot 1 — delivery: concrete free-shipping threshold if configured,
  // otherwise a generic (but still true, for every store) delivery signal.
  items.push(
    showFreeDelivery
      ? {
          icon: <Truck className="h-4 w-4" />,
          title: t.product.freeDelivery,
          sub: `${t.product.ordersOver} ${currency}${n(freeShippingThreshold!)}`,
        }
      : {
          icon: <Truck className="h-4 w-4" />,
          title: t.home.trustFastDelivery,
          sub: t.home.trustNationwide,
        }
  );

  // Slot 2 — returns if the store configured a real window, "all sales
  // final" only when that's an explicit deliberate choice (0, not unset),
  // otherwise Cash on Delivery — the universal trust signal in this market.
  if (showEasyReturns) {
    items.push({
      icon: <RefreshCw className="h-4 w-4" />,
      title: t.product.easyReturns,
      sub: `${t.product.within} ${n(returnPolicyDays!)} ${returnPolicyDays! > 1 ? t.product.days : t.product.day}`,
    });
  } else if (showNoReturn) {
    items.push({
      icon: <RefreshCw className="h-4 w-4" />,
      title: t.product.noReturns,
      sub: t.product.allSalesFinal,
    });
  } else {
    items.push({
      icon: <Wallet className="h-4 w-4" />,
      title: t.home.trustCod,
      sub: t.home.trustPayOnArrival,
    });
  }

  // Slot 3 — quality, always shown.
  items.push({
    icon: <BadgeCheck className="h-4 w-4" />,
    title: t.home.trustGenuine,
    sub: t.home.trustQualityChecked,
  });

  // Slot 4 — payment security, always shown.
  items.push({
    icon: <ShieldCheck className="h-4 w-4" />,
    title: t.product.securePayment,
    sub: t.product.hundredProtected,
  });

  return (
    <div className="bg-white dark:bg-gray-900/40 border-t border-stone-100 dark:border-gray-800/60 [content-visibility:auto] [contain-intrinsic-size:auto_none_auto_120px]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-5 gap-x-3">
          {items.map((item, i) => (
            <m.div
              key={i}
              initial={{ y: 6 }}
              animate={{ y: 0 }}
              transition={{ delay: i * 0.06, duration: 0.3 }}
              className="min-w-0 flex flex-col items-center text-center gap-1.5 sm:gap-2"
            >
              <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                {item.icon}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-bold text-stone-900 dark:text-white leading-snug">
                  {item.title}
                </p>
                <p className="text-[10px] sm:text-[11px] text-stone-400 dark:text-gray-500 leading-snug">
                  {item.sub}
                </p>
              </div>
            </m.div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   CATEGORY SCROLL ROW — always a single horizontally-scrollable
   row (mobile and desktop alike), never a wrapping grid, so any
   number of categories stays one line. Arrow buttons appear only
   once the row actually overflows its own width — measured live,
   not guessed from the category count, since the same count can
   fit or overflow depending on viewport width (a wide desktop
   screen can fit 10 circles that would overflow at 6 on a laptop).
   Each arrow also hides itself once scrolled to that end.
───────────────────────────────────────────────────────── */
function CategoryScrollRow({ categories, store_slug }: { categories: Category[]; store_slug: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const measure = () => {
    const el = scrollRef.current;
    if (!el) return;
    setOverflowing(el.scrollWidth > el.clientWidth + 1);
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  };

  // ResizeObserver instead of measuring in the effect + a window resize
  // listener: it fires once after the browser's own layout (no forced
  // synchronous layout during hydration) and again whenever the row's size
  // actually changes.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [categories.length]);
  useScrollEdgeHints(scrollRef, categories.length);

  const scroll = (direction: 1 | -1) => {
    scrollRef.current?.scrollBy({ left: direction * 260, behavior: "smooth" });
  };

  return (
    <div className="relative">
      {overflowing && !atStart && (
        <div className="pointer-events-none absolute -left-4 top-1 bottom-3 z-10 hidden items-center sm:flex">
          <button
            type="button"
            onClick={() => scroll(-1)}
            aria-label="Scroll categories left"
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-background border border-border shadow-md text-foreground hover:bg-accent transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      )}
      {overflowing && !atEnd && (
        <div className="pointer-events-none absolute -right-4 top-1 bottom-3 z-10 hidden items-center sm:flex">
          <button
            type="button"
            onClick={() => scroll(1)}
            aria-label="Scroll categories right"
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-background border border-border shadow-md text-foreground hover:bg-accent transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={measure}
        className="scroll-fade-x flex gap-3 sm:gap-4 overflow-x-auto scroll-smooth p-1 pb-3 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {categories.map((cat, i) => (
          <CategoryAvatar key={cat.id} category={cat} store_slug={store_slug} index={i} />
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   CATEGORY AVATAR — card with the picture and the name below it, same design on every
   screen size (see CategoryScrollRow above for the row itself).
   Falls back to a generic tag icon when the category has no
   image set yet.
───────────────────────────────────────────────────────── */
interface CategoryAvatarProps {
  category: Category;
  store_slug: string;
  index: number;
}

function CategoryAvatar({ category, store_slug, index }: CategoryAvatarProps) {
  return (
    <m.div
      initial={{ y: 12 }}
      animate={{ y: 0 }}
      transition={{ delay: Math.min(index * 0.05, 0.4), duration: 0.32, ease: "easeOut" }}
      className="shrink-0 w-28 sm:w-36"
    >
      <HoverPrefetchLink
        href={`${storeBase(store_slug)}/category/${encodeURIComponent(category.slug)}`}
        className="group block rounded-2xl border border-border bg-card p-2 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
      >
        <div className="relative h-24 w-full overflow-hidden rounded-xl bg-muted sm:h-32">
          {category.image_url ? (
            <Image
              src={category.image_url}
              alt={category.name}
              fill
              // The cards visible on a phone start loading with the page (React
              // preloads every non-lazy <img> from <head>) but at low priority, so
              // they never hold up the hero image (LCP). The rest lazy-load.
              {...(index < 3 ? { loading: "eager", fetchPriority: "low" } : { loading: "lazy" })}
              className="object-cover transition-transform duration-300 group-hover:scale-105"
              sizes="(min-width: 640px) 144px, 112px"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Tag className="h-6 w-6 text-muted-foreground" />
            </div>
          )}
          <span
            aria-hidden
            className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-foreground shadow-sm transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
        <p className="mt-2 min-h-[2.5em] px-1 text-center text-[13px] font-bold leading-snug tracking-tight text-foreground line-clamp-2 sm:text-sm">
          {category.name}
        </p>
      </HoverPrefetchLink>
    </m.div>
  );
}

/* ─────────────────────────────────────────────────────────
   PRODUCT CARD — bento grid (all screen sizes)
───────────────────────────────────────────────────────── */
interface ProductCardProps {
  product: Product;
  store_slug: string;
  onAddToCart: (p: Product) => void;
  loadingProductId: string | null;
  isProductInStock: (p: Product) => boolean;
  className: string;
  imageClassName: string;
  isHero: boolean;
  index: number;
  currencyIcon: React.ReactNode;
}

function ProductCard({
  product,
  store_slug,
  onAddToCart,
  loadingProductId,
  isProductInStock,
  className,
  imageClassName,
  isHero,
  index,
  currencyIcon,
}: ProductCardProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const inStock = isProductInStock(product);
  const imageUrl = product.images?.[0] ?? product.primary_image?.image_url ?? null;

  const hasVariants = product.variants && product.variants.length > 0;
  // Bundles with a customer-selectable slot (option_group_id) need the same
  // "don't guess for them" treatment as variants — see bundle_has_options.
  const needsConfiguration =
    hasVariants || (product.product_type === "bundle" && product.bundle_has_options === true);
  const firstVariant = product.variants?.[0];
  const originalPrice = firstVariant?.base_price ?? product.base_price;
  const price =
    firstVariant?.discounted_price && firstVariant.discounted_price > 0
      ? firstVariant.discounted_price
      : (firstVariant?.base_price ?? product.discounted_price ?? product.base_price);
  const hasDiscount = originalPrice > price;
  const discountPct = hasDiscount
    ? Math.round(((originalPrice - price) / originalPrice) * 100)
    : 0;
  const bundleSavings =
    product.product_type === "bundle" && (product.component_value ?? 0) > price
      ? product.component_value! - price
      : 0;
  // No recipe saving, but the bundle's own crossed-out price is higher: still say how much is saved.
  const listSavings =
    product.product_type === "bundle" && bundleSavings === 0 && hasDiscount ? originalPrice - price : 0;

  return (
    <m.article
      initial={{ y: 18 }}
      animate={{ y: 0 }}
      transition={{ delay: index * 0.07, duration: 0.38 }}
      className={`group relative flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-gray-900 border border-stone-100 dark:border-gray-800 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 ${className}`}
    >
      <HoverPrefetchLink
        href={`${storeBase(store_slug)}/product/${product.slug}`}
        className={`relative block overflow-hidden bg-stone-50 dark:bg-gray-800 shrink-0 ${imageClassName}`}
      >
        <ProductImage
          src={imageUrl}
          alt={product.name}
          className="object-cover group-hover:scale-[1.05] transition-transform duration-500 ease-out"
          sizes={isHero ? "50vw" : "25vw"}
        />

        {isHero && (
          <div className="absolute inset-0 bg-linear-to-t from-black/65 via-black/15 to-transparent" />
        )}

        <div className="absolute top-3 left-3 flex flex-col gap-1.5 z-10">
          {hasDiscount && (
            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-primary text-primary-foreground shadow-sm tracking-wide">
              -{n(discountPct)}%
            </span>
          )}
          {!inStock && (
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-primary/80 backdrop-blur-sm text-primary-foreground">
              {t.home.soldOut}
            </span>
          )}
        </div>

        {isHero && (
          <div className="absolute bottom-0 inset-x-0 p-5 z-10">
            <p className="text-white font-bold text-lg leading-snug line-clamp-2 drop-shadow-sm">
              {product.name}
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="text-white font-black text-base drop-shadow">
                {currencyIcon}{n(Number(price).toLocaleString())}
              </span>
              {hasDiscount && (
                <span className="text-white/55 text-xs line-through font-medium">
                  {currencyIcon}{n(Number(originalPrice).toLocaleString())}
                </span>
              )}
            </div>
            {(bundleSavings > 0 || listSavings > 0) && (
              <p className="mt-1 text-[11px] font-bold text-emerald-300 drop-shadow-sm">
                Save {currencyIcon}{n(Number(bundleSavings || listSavings).toLocaleString())}
                {bundleSavings > 0 ? " vs. buying separately" : ""}
              </p>
            )}
          </div>
        )}

        {/* Hover quick-add overlay — desktop only */}
        <div className="hidden sm:block absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out p-3 z-20">
          {needsConfiguration ? (
            // Variants require picking size/color on the PDP — clicking here
            // just bubbles up to the parent Link and navigates there.
            <button className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/96 dark:bg-gray-900/96 backdrop-blur-sm text-stone-900 dark:text-white text-xs font-bold shadow-lg hover:bg-white dark:hover:bg-gray-800 transition-colors duration-150">
              <Eye className="h-3.5 w-3.5" />
              {t.card.viewOptions}
            </button>
          ) : (
            <button
              onClick={(e) => { e.preventDefault(); onAddToCart(product); }}
              disabled={!inStock || loadingProductId === product.id}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/96 dark:bg-gray-900/96 backdrop-blur-sm text-stone-900 dark:text-white text-xs font-bold shadow-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white dark:hover:bg-gray-800 transition-colors duration-150"
            >
              {loadingProductId === product.id
                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                : <ShoppingBag className="h-3.5 w-3.5" />
              }
              {inStock ? t.home.quickAdd : t.home.outOfStock}
            </button>
          )}
        </div>
      </HoverPrefetchLink>

      {!isHero && (
        <div className="flex items-start justify-between gap-2 px-3.5 py-3">
          <div className="flex-1 min-w-0">
            <HoverPrefetchLink href={`${storeBase(store_slug)}/product/${product.slug}`}>
              <p className="text-[13px] font-semibold text-stone-800 dark:text-gray-100 line-clamp-2 leading-snug hover:text-stone-600 dark:hover:text-gray-300 transition-colors duration-150">
                {product.name}
              </p>
            </HoverPrefetchLink>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-sm font-black text-stone-900 dark:text-white">
                {currencyIcon}{n(Number(price).toLocaleString())}
              </span>
              {hasDiscount && (
                <span className="text-[11px] text-stone-400 dark:text-gray-500 line-through">
                  {currencyIcon}{n(Number(originalPrice).toLocaleString())}
                </span>
              )}
            </div>
            {(bundleSavings > 0 || listSavings > 0) && (
              <p className="mt-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                Save {currencyIcon}{n(Number(bundleSavings || listSavings).toLocaleString())}
                {bundleSavings > 0 ? " separately" : ""}
              </p>
            )}
          </div>

          {/* Mobile add button */}
          {needsConfiguration ? (
            <HoverPrefetchLink
              href={`${storeBase(store_slug)}/product/${product.slug}`}
              aria-label={`${t.card.viewOptions} — ${product.name}`}
              className="sm:hidden shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground active:scale-90 transition-all duration-150 shadow-sm"
            >
              <Eye className="h-3.5 w-3.5" />
            </HoverPrefetchLink>
          ) : (
            <button
              onClick={() => onAddToCart(product)}
              disabled={!inStock || loadingProductId === product.id}
              aria-label={`Add ${product.name} to cart`}
              className="sm:hidden shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed active:scale-90 transition-all duration-150 shadow-sm"
            >
              {loadingProductId === product.id
                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                : <ShoppingBag className="h-3.5 w-3.5" />
              }
            </button>
          )}
        </div>
      )}

      {/* Hero mobile add button */}
      {isHero && (
        needsConfiguration ? (
          <HoverPrefetchLink
            href={`${storeBase(store_slug)}/product/${product.slug}`}
            aria-label={`${t.card.viewOptions} — ${product.name}`}
            className="sm:hidden absolute bottom-4 right-4 z-20 flex items-center justify-center w-10 h-10 rounded-full bg-white text-stone-900 shadow-lg active:scale-90 transition-all duration-150"
          >
            <Eye className="h-4 w-4" />
          </HoverPrefetchLink>
        ) : (
          <button
            onClick={() => onAddToCart(product)}
            disabled={!inStock || loadingProductId === product.id}
            aria-label={`Add ${product.name} to cart`}
            className="sm:hidden absolute bottom-4 right-4 z-20 flex items-center justify-center w-10 h-10 rounded-full bg-white text-stone-900 shadow-lg disabled:opacity-40 disabled:cursor-not-allowed active:scale-90 transition-all duration-150"
          >
            {loadingProductId === product.id
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : <ShoppingBag className="h-4 w-4" />
            }
          </button>
        )
      )}
    </m.article>
  );
}

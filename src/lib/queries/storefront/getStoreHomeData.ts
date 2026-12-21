import { getStoreBySlugFull, type StoreFull } from "@/lib/queries/stores/getStoreBySlugFull";
import { getStoreWhatsApp } from "@/lib/queries/stores/getStoreWhatsApp";
import { getStoreSettings } from "@/lib/queries/stores/getStoreSettings";
import { getFeaturedProducts } from "@/lib/queries/products/getFeaturedProducts";
import { getActiveFlashSaleProducts } from "@/lib/queries/products/getActiveFlashSaleProducts";
import { getBestSellerProducts } from "@/lib/queries/products/getBestSellerProducts";
import { getFlashSoldUnits } from "@/lib/queries/products/getFlashSoldUnits";
import { getHomeRingProducts } from "@/lib/queries/storefront/homeRing/getHomeRingProducts";
import { getHomeTogetherSets, type HomeTogetherSet } from "@/lib/queries/storefront/togetherSets/getHomeTogetherSets";
import { clientGetProducts } from "@/lib/queries/products/clientGetProducts";
import { getStorefrontBundles } from "@/lib/queries/bundles/getStorefrontBundles";
import { getActiveHeroSlides } from "@/lib/queries/storefront/heroSlides/getActiveHeroSlides";
import { getStorefrontCoupons } from "@/lib/queries/coupons/getStorefrontCoupons";
import { getActivePromoBanners } from "@/lib/queries/storefront/promoBanners/getActivePromoBanners";
import { getCategoriesQuery } from "@/lib/queries/categories/getCategories";
import { getStoreRatingSummary } from "@/lib/queries/storeReviews/getStoreRatingSummary";
import { getStorefrontBrands } from "@/lib/queries/brands/getStorefrontBrands";
import { supabase } from "@/lib/supabase";
import { ProductStatus } from "@/lib/types/enums";
import type { Product } from "@/lib/types/product";
import type { Category } from "@/lib/types/category";
import type { Coupon } from "@/lib/types/coupon";
import type { HeroSlide } from "@/lib/types/heroSlide";
import type { PromoBanner } from "@/lib/types/promoBanner";
import type { StorefrontBrand } from "@/lib/types/brand";
import type { StoreSettings } from "@/lib/types/store/store";

/** Products in the home page's "Picked for you" grid (before best sellers are added). */
const FEATURED_LIMIT = 8;

export interface StoreHomeData {
  store: StoreFull;
  /** Number for the WhatsApp banner; null when the owner turned chat off or has no number. */
  whatsappPhone: string | null;
  settings: StoreSettings | null;
  categories: Category[];
  brands: StorefrontBrand[];
  bundles: Product[];
  /** All active bundles; the home section only previews the first few. */
  bundleTotal: number;
  flashSaleProducts: Product[];
  /** Units sold of each flash-sale product since its sale began, by product id; missing = none sold. */
  flashSold: Record<string, number>;
  /** Products the owner picked for the home ring, in order; empty when the page should choose automatically. */
  ringPicks: Product[];
  /** The owner's live Better together sets with their products. */
  togetherSets: HomeTogetherSet[];
  /** Top sellers of the last 90 days; empty when the store has too few sales to call any "best". */
  bestSellerProducts: Product[];
  ratingSummary: { average: number; total: number };
  heroSlides: HeroSlide[];
  coupons: Coupon[];
  promoBanners: PromoBanner[];
  featuredProducts: Product[];
  /** false when the store has no featured products and `featuredProducts` is the newest stock instead. */
  isFeaturedSection: boolean;
}

/**
 * Everything the store home page renders, loaded on the server so the first
 * HTML response already contains the store's name, description, categories
 * and products — crawlers and link previews don't run the client fetch.
 * @returns the page data, or null when the slug matches no store
 */
export async function getStoreHomeData(storeSlug: string): Promise<StoreHomeData | null> {
  const store = await getStoreBySlugFull(storeSlug);
  if (!store) return null;

  const [categories, brands, featured, bundles, bundleCount, settings, flashSaleProducts, ratingSummary, heroSlides, liveCoupons, promoBanners, bestSellerProducts] =
    await Promise.all([
      getCategoriesQuery(store.id),
      getStorefrontBrands(storeSlug),
      getFeaturedProducts(storeSlug, FEATURED_LIMIT),
      getStorefrontBundles(storeSlug, 4),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("store_id", store.id)
        .eq("status", ProductStatus.ACTIVE)
        .eq("product_type", "bundle"),
      getStoreSettings(store.id),
      getActiveFlashSaleProducts(storeSlug, 8),
      getStoreRatingSummary(store.id),
      getActiveHeroSlides(store.id),
      getStorefrontCoupons(store.id),
      getActivePromoBanners(store.id),
      // A failed ranking must never take the home page down with it.
      getBestSellerProducts(store.id, 8).catch((): Product[] => []),
    ]);

  // Explicitly newest — this block is the fallback for a store with no
  // featured products, so it should surface recent stock rather than the top
  // of the shop's own A–Z/dragged order.
  const featuredProducts =
    featured.length > 0
      ? featured
      : (await clientGetProducts(storeSlug, 1, FEATURED_LIMIT, undefined, undefined, "newest")).products;

  const [whatsapp, flashSold, ringPicks, togetherSets] = await Promise.all([
    getStoreWhatsApp(store.id, store.contact_phone),
    // The bar is a nice-to-have: a failed count must never take the page down.
    getFlashSoldUnits(store.id, flashSaleProducts).catch((): Record<string, number> => ({})),
    // The owner's own ring choice; empty or unreadable means the page picks automatically.
    getHomeRingProducts(store.id).catch((): Product[] => []),
    // Better together sets; none (or an unreadable table) just means no section.
    getHomeTogetherSets(store.id).catch((): HomeTogetherSet[] => []),
  ]);

  return {
    store,
    whatsappPhone: whatsapp.phone,
    settings,
    categories: categories.data ?? [],
    brands,
    bundles,
    bundleTotal: bundleCount.count ?? bundles.length,
    flashSaleProducts,
    flashSold,
    ringPicks,
    togetherSets,
    bestSellerProducts,
    ratingSummary,
    heroSlides,
    // The strip rotates through these — capped so a store with many coupons
    // doesn't turn the homepage banner into an endless loop.
    coupons: liveCoupons.slice(0, 5),
    promoBanners,
    featuredProducts,
    isFeaturedSection: featured.length > 0,
  };
}

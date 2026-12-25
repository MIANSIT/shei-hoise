import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createNormalClient } from "@/lib/supabase/client";
import { safeJsonLd } from "@/lib/utils/safeJsonLd";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getEffectivePrice, type EffectivePriceInput } from "@/lib/utils/getEffectivePrice";
import { isOnOwnDomain, storeUrl } from "@/lib/utils/storeUrl";
import { returnPolicyJsonLd, shippingDetailsJsonLd } from "@/lib/utils/offerPolicyJsonLd";
import type { ShippingFee } from "@/lib/types/store/store";

export const revalidate = 300; // cache for 5 minutes on Vercel CDN

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

/**
 * The lookup succeeded and there is no such product in this store. Kept apart
 * from `null` (a failed query) so a database hiccup never answers search
 * engines with a 404 for a product that exists.
 */
const MISSING = "missing" as const;

interface StoreOfferSettings {
  currency?: string | null;
  return_policy_days?: number | null;
  processing_time_days?: number | null;
  shipping_fees?: ShippingFee[] | null;
}

// React.cache() deduplicates this fetch — called once in generateMetadata,
// once in ProductLayout, but only hits the DB once per request.
const fetchProductData = cache(async (store_slug: string, slug: string) => {
  const supabase = createNormalClient();

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select("id, store_name, store_settings(currency, return_policy_days, processing_time_days, shipping_fees)")
    .eq("store_slug", store_slug)
    .maybeSingle();

  if (storeError) return null;
  if (!store) return MISSING;

  const { data: product, error: productError } = await supabase
    .from("products")
    .select(
      "id, name, sku, free_delivery, meta_title, meta_description, short_description, base_price, discounted_price, sale_starts_at, sale_ends_at, product_images(image_url, is_primary), product_inventory(quantity_available, quantity_reserved), product_variants(is_active, base_price, discounted_price, sale_starts_at, sale_ends_at, product_inventory(quantity_available, quantity_reserved)), categories(id, name, slug)",
    )
    .eq("slug", slug)
    .eq("store_id", store.id)
    .maybeSingle();

  if (productError) return null;
  if (!product) return MISSING;

  const rawSettings = store.store_settings as StoreOfferSettings | StoreOfferSettings[] | null;
  const settings = Array.isArray(rawSettings) ? rawSettings[0] : rawSettings;

  return { store, product, currency: settings?.currency ?? "BDT", settings };
});

interface InventoryRow {
  quantity_available: number;
  quantity_reserved: number;
}

interface VariantRow extends EffectivePriceInput {
  is_active: boolean | null;
  product_inventory: InventoryRow[] | InventoryRow | null;
}

/** Units that can still be sold. Accepts one row or a list, as PostgREST returns either. */
function sellableUnits(inventory: InventoryRow[] | InventoryRow | null): number {
  const rows = Array.isArray(inventory) ? inventory : inventory ? [inventory] : [];
  return rows.reduce((sum, row) => sum + row.quantity_available - row.quantity_reserved, 0);
}

/**
 * The product's own brand, if it has one. Asked for separately so a database
 * without brands still renders the page. Never the store's name.
 */
async function getProductBrandName(productId: string): Promise<string | null> {
  const { data: product } = await supabaseAdmin.from("products").select("brand_id").eq("id", productId).maybeSingle();
  if (!product?.brand_id) return null;
  const { data: brand } = await supabaseAdmin.from("brands").select("name").eq("id", product.brand_id).maybeSingle();
  return brand?.name ?? null;
}

interface FallbackDescriptionInput {
  name: string;
  base_price: number | string | null;
  discounted_price?: number | string | null;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
  categories?: unknown;
}

/**
 * Used when the owner wrote no description. "Buy X at Y" alone gave Google
 * almost nothing to match on; this adds the category and current price.
 */
function fallbackDescription(product: FallbackDescriptionInput, storeName: string, currency: string): string {
  const rawCategory = product.categories as { name?: string } | { name?: string }[] | null | undefined;
  const categoryName = (Array.isArray(rawCategory) ? rawCategory[0]?.name : rawCategory?.name)?.trim();
  const basePrice = Number(product.base_price);
  const price =
    basePrice > 0
      ? getEffectivePrice({
          base_price: basePrice,
          discounted_price: product.discounted_price != null ? Number(product.discounted_price) : null,
          sale_starts_at: product.sale_starts_at ?? null,
          sale_ends_at: product.sale_ends_at ?? null,
        }).price
      : null;
  const priceText = price ? ` Price ${currency === "BDT" ? "৳" : `${currency} `}${price.toLocaleString("en-US")}.` : "";
  const categoryText = categoryName ? ` in ${categoryName}` : "";
  return `Buy ${product.name}${categoryText} from ${storeName}.${priceText} Order online.`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ store_slug: string; slug: string }>;
}): Promise<Metadata> {
  const { store_slug, slug } = await params;
  const result = await fetchProductData(store_slug, slug);

  if (!result || result === MISSING) return { title: "Product Not Found", robots: { index: false } };
  const { store, product } = result;

  const title = (product.meta_title || product.name) as string;
  const description = (product.meta_description ||
    product.short_description ||
    fallbackDescription(product, store.store_name, result.currency)) as string;

  const images =
    (product.product_images as { image_url: string; is_primary: boolean }[] | null) ?? [];
  const primaryImage =
    images.find((img) => img.is_primary)?.image_url ?? images[0]?.image_url;

  const productUrl = await storeUrl(store_slug, `/product/${slug}`);

  return {
    // The store layout's title template adds "| Store name"; adding it here too repeated it.
    title,
    description,
    alternates: { canonical: productUrl },
    openGraph: {
      title: `${title} | ${store.store_name}`,
      description,
      url: productUrl,
      siteName: store.store_name,
      images: primaryImage ? [{ url: primaryImage, alt: title }] : [],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${store.store_name}`,
      description,
      images: primaryImage ? [primaryImage] : [],
    },
  };
}

interface ProductLayoutProps {
  children: React.ReactNode;
  params: Promise<{ store_slug: string; slug: string }>;
}

export default async function ProductLayout({ children, params }: ProductLayoutProps) {
  const { store_slug, slug } = await params;
  const result = await fetchProductData(store_slug, slug);

  // A real 404 (not "200 OK" with a not-found message) so search engines drop it.
  if (result === MISSING) notFound();
  if (!result) return <>{children}</>;

  const { store, product, currency } = result;
  const returnPolicy = returnPolicyJsonLd(result.settings?.return_policy_days ?? null);
  const shippingDetails = shippingDetailsJsonLd({
    fees: result.settings?.shipping_fees ?? null,
    currency,
    processingDays: result.settings?.processing_time_days ?? null,
    freeDelivery: product.free_delivery === true,
  });

  // Same rules as the shop: a variant product is priced by its cheapest active
  // variant and stocked by its variants; a discount counts only inside its sale window.
  const variants = ((product.product_variants ?? []) as unknown as VariantRow[]).filter((v) => v.is_active !== false);
  const priced: EffectivePriceInput[] = variants.filter((v) => Number(v.base_price) > 0);
  const effectivePrice = Math.min(
    ...(priced.length > 0 ? priced : [product as unknown as EffectivePriceInput]).map(
      (item) => getEffectivePrice({ ...item, base_price: Number(item.base_price) }).price,
    ),
  );
  const totalAvailable =
    variants.length > 0
      ? variants.reduce((sum, v) => sum + sellableUnits(v.product_inventory), 0)
      : sellableUnits(product.product_inventory as InventoryRow[] | null);
  const availability = totalAvailable > 0 ? "instock" : "oos";
  const brandName = await getProductBrandName(product.id as string);

  const images =
    (product.product_images as { image_url: string; is_primary: boolean }[] | null) ?? [];
  const sortedImages = [...images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
  const productUrl = await storeUrl(store_slug, `/product/${slug}`);
  const storeHomeUrl = await storeUrl(store_slug);

  type CategoryRow = { id: string; name: string; slug: string };
  const rawCategory = product.categories as CategoryRow | CategoryRow[] | null;
  const category = Array.isArray(rawCategory) ? (rawCategory[0] ?? null) : rawCategory;

  // Breadcrumb structured data — shows the Home > Store > Category > Product
  // trail directly in the search result instead of a bare URL, and tells
  // Google how this product nests under the store and its category.
  // A store on its own domain has no Shei Hoise "Home" above it.
  const breadcrumbItems = [
    ...((await isOnOwnDomain(store_slug)) ? [] : [{ name: "Home", item: baseUrl }]),
    { name: store.store_name, item: storeHomeUrl },
    ...(category ? [{ name: category.name, item: `${storeHomeUrl}/category/${encodeURIComponent(category.slug)}` }] : []),
    { name: product.name, item: productUrl },
  ];
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: crumb.item,
    })),
  };

  // Product structured data — lets Google show price/availability directly in
  // search results and match category-level searches (e.g. "cat food") to
  // this exact product instead of guessing from visible text alone.
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description:
      product.meta_description || product.short_description || fallbackDescription(product, store.store_name, currency),
    image: sortedImages.map((img) => img.image_url),
    sku: (product.sku as string | null) || product.id,
    ...(brandName ? { brand: { "@type": "Brand", name: brandName } } : {}),
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: currency,
      price: effectivePrice,
      availability: `https://schema.org/${availability === "instock" ? "InStock" : "OutOfStock"}`,
      seller: { "@type": "Organization", name: store.store_name },
      ...(returnPolicy ? { hasMerchantReturnPolicy: returnPolicy } : {}),
      ...(shippingDetails ? { shippingDetails } : {}),
    },
  };

  return (
    <>
      {/* React 19 hoists individual <meta> tags to <head> automatically. */}
      <meta property="product:price:amount" content={String(effectivePrice)} />
      <meta property="product:price:currency" content={currency} />
      <meta property="product:availability" content={availability} />
      <meta property="product:retailer_item_id" content={product.id as string} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}

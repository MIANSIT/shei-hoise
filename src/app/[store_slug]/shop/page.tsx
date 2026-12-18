import type { Metadata } from "next";
import ShopClient from "./ShopClient";
import { getStoreBySlugFull } from "@/lib/queries/stores/getStoreBySlugFull";

interface ShopPageProps {
  params: Promise<{ store_slug: string }>;
}

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

/** The shop is its own page, not a copy of the store home: own title and canonical. */
export async function generateMetadata({ params }: ShopPageProps): Promise<Metadata> {
  const { store_slug } = await params;
  const store = await getStoreBySlugFull(store_slug);
  const shopUrl = `${baseUrl}/${store_slug}/shop`;
  const storeName = store?.store_name ?? "Shop";
  const description = `Browse every product from ${storeName} and order online.`;

  return {
    // The store layout's template turns this into "All products | Store name".
    title: "All products",
    description,
    alternates: { canonical: shopUrl },
    openGraph: { title: `All products | ${storeName}`, description, url: shopUrl, type: "website" },
  };
}

export default async function ShopPage({ params }: ShopPageProps) {
  const { store_slug } = await params;
  return <ShopClient storeSlug={store_slug} />;
}

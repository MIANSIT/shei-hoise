import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getStoreHomeData } from "@/lib/queries/storefront/getStoreHomeData";
import StoreHomeClient from "./StoreHomeClient";

// Hero slides, coupons, flash sales and stock change from the dashboard
// without revalidating this route, so it renders fresh on every request
// rather than serving a cached copy up to a few minutes old.
export const dynamic = "force-dynamic";

interface StoreHomePageProps {
  params: Promise<{ store_slug: string }>;
}

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

/** Title, description and social tags come from the store layout; only the canonical is page-specific. */
export async function generateMetadata({ params }: StoreHomePageProps): Promise<Metadata> {
  const { store_slug } = await params;
  return { alternates: { canonical: `${baseUrl}/${store_slug}` } };
}

export default async function StoreHomePage({ params }: StoreHomePageProps) {
  const { store_slug } = await params;
  const data = await getStoreHomeData(store_slug);
  if (!data) notFound();

  return <StoreHomeClient storeSlug={store_slug} data={data} />;
}

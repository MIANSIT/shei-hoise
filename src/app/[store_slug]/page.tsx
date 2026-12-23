import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getStoreHomeData } from "@/lib/queries/storefront/getStoreHomeData";
import StoreHomeClient from "./StoreHomeClient";
import { ENTERPRISE_LANDINGS } from "@/enterprise/landings";
import { storeUrl } from "@/lib/utils/storeUrl";

// Hero slides, coupons, flash sales and stock change from the dashboard
// without revalidating this route, so it renders fresh on every request
// rather than serving a cached copy up to a few minutes old.
export const dynamic = "force-dynamic";

interface StoreHomePageProps {
  params: Promise<{ store_slug: string }>;
}

/** Title, description and social tags come from the store layout; only the canonical is page-specific. */
export async function generateMetadata({ params }: StoreHomePageProps): Promise<Metadata> {
  const { store_slug } = await params;
  return { alternates: { canonical: await storeUrl(store_slug) } };
}

export default async function StoreHomePage({ params }: StoreHomePageProps) {
  const { store_slug } = await params;
  const data = await getStoreHomeData(store_slug);
  if (!data) notFound();

  const Landing = ENTERPRISE_LANDINGS[store_slug];
  if (Landing) return <Landing storeSlug={store_slug} data={data} />;

  return <StoreHomeClient storeSlug={store_slug} data={data} />;
}

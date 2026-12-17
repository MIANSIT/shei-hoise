import type { Metadata } from "next";
import type { ReactNode } from "react";
import { OrderPayNow } from "@/app/components/storefront/payment/OrderPayNow";

// Private, per-visitor page: keep it out of search results. Its own title so
// it no longer shares the store home page's.
export const metadata: Metadata = {
  title: "Order status",
  robots: { index: false, follow: false },
};

export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ store_slug: string }> }) {
  const { store_slug } = await params;
  return (
    <>
      <OrderPayNow storeSlug={store_slug} />
      {children}
    </>
  );
}

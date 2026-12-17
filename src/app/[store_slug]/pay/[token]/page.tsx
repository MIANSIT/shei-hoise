import type { Metadata } from "next";
import Link from "next/link";
import { PayOrderView } from "@/app/components/storefront/payment/PayOrderView";
import { getPayPage } from "@/lib/queries/onlinePayment/customer";

// A private link: never cached and never listed by search engines.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payment", robots: { index: false, follow: false } };

export default async function PayPage({ params }: { params: Promise<{ store_slug: string; token: string }> }) {
  const { store_slug, token } = await params;
  const data = await getPayPage(token);

  if (!data) {
    return (
      <div className="mx-auto max-w-md px-4 py-32 text-center space-y-3">
        <p className="font-semibold">This payment link does not work.</p>
        <p className="text-sm text-muted-foreground">এই পেমেন্ট লিংকটি কাজ করছে না।</p>
        <Link href={`/${store_slug}`} className="text-sm font-bold text-primary underline">
          Back to shop
        </Link>
      </div>
    );
  }

  return <PayOrderView storeSlug={store_slug} token={token} initial={data} />;
}

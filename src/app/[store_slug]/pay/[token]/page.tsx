import { storeHome } from "@/lib/utils/storePath";
import type { Metadata } from "next";
import Link from "next/link";
import { PayOrderView } from "@/app/components/storefront/payment/PayOrderView";
import { getPayPage } from "@/lib/queries/onlinePayment/customer";
import { getStoreBySlugFull } from "@/lib/queries/stores/getStoreBySlugFull";

// A private link: never cached and never listed by search engines.
export const dynamic = "force-dynamic";

/** What WhatsApp and other apps show for the link: the shop and a plain "pay for your order", never order details. */
export async function generateMetadata({ params }: { params: Promise<{ store_slug: string }> }): Promise<Metadata> {
  const { store_slug } = await params;
  const store = await getStoreBySlugFull(store_slug);
  const shop = store?.store_name ?? "";
  const title = shop ? `Pay for your order – ${shop}` : "Pay for your order";
  const description = "Open this link to pay for your order. আপনার অর্ডারের টাকা দিতে লিংকটি খুলুন।";
  const image = store?.logo_url ? [{ url: store.logo_url, alt: shop }] : [];
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, siteName: shop || undefined, images: image, type: "website" },
    twitter: { card: "summary", title, description, images: image.map((i) => i.url) },
  };
}

export default async function PayPage({ params }: { params: Promise<{ store_slug: string; token: string }> }) {
  const { store_slug, token } = await params;
  const data = await getPayPage(token);

  if (!data) {
    return (
      <div className="mx-auto max-w-md px-4 py-32 text-center space-y-3">
        <p className="font-semibold">This payment link does not work.</p>
        <p className="text-sm text-muted-foreground">এই পেমেন্ট লিংকটি কাজ করছে না।</p>
        <Link href={`${storeHome(store_slug)}`} className="text-sm font-bold text-primary underline">
          Back to shop
        </Link>
      </div>
    );
  }

  return <PayOrderView storeSlug={store_slug} token={token} initial={data} />;
}

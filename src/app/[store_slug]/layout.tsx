import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const revalidate = 300; // cache store layout for 5 minutes on Vercel CDN
import StoreHeader from "@/app/components/common/StoreHeader";
import StoreFooter from "@/app/components/common/storeFooter/StoreFooter";
import { FacebookPixelScript } from "@/app/components/common/FacebookPixelScript";
import { GoogleTagScript } from "@/app/components/common/GoogleTagScript";
import { StoreOffline } from "@/app/components/common/StoreOffline";
import { footerContent } from "@/lib/store/footerContent";
import { getStoreBySlugFull } from "@/lib/queries/stores/getStoreBySlugFull";
import { getStoreBranding } from "@/lib/queries/stores/getStoreBranding";
import { getStoreSettings } from "@/lib/queries/stores/getStoreSettings";
import { getActiveAnnouncements } from "@/lib/queries/storefront/announcements/getActiveAnnouncements";
import { getStoreAccessStateAdmin } from "@/lib/utils/getStoreAccessStateAdmin";
import { buildStoreThemeCss, deriveStoreThemeVars, isBrandPalette } from "@/lib/utils/storeTheme";
import { WhatsAppChatButton } from "@/app/components/storefront/WhatsAppChatButton";
import { getStoreSocialLinks } from "@/lib/queries/stores/getStoreSocialLinks";
import { getStoreWhatsApp } from "@/lib/queries/stores/getStoreWhatsApp";
import { AnnouncementBar } from "@/app/components/common/AnnouncementBar";
import { PayReminder } from "@/app/components/storefront/payment/PayReminder";
import { safeJsonLd } from "@/lib/utils/safeJsonLd";
import { storeUrl } from "@/lib/utils/storeUrl";
import { isOwnDomainMode, storeBase } from "@/lib/utils/storePath";
import { StoreDomainMode } from "@/app/components/storefront/StoreDomainMode";

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export async function generateMetadata({
  params,
}: {
  params: Promise<{ store_slug: string }>;
}): Promise<Metadata> {
  const { store_slug } = await params;
  const store = await getStoreBySlugFull(store_slug);

  if (!store) {
    return { title: "Store Not Found" };
  }

  const storeHomeUrl = await storeUrl(store_slug);

  // An offline store (taken down by admin, or subscription lapsed past grace)
  // renders the "temporarily unavailable" page with 200 OK — keep it out of
  // search results until it is back, without a 404 that would drop its pages
  // for longer than the outage. Same rules as StoreLayout below.
  const isOffline =
    !store.is_active || (await getStoreAccessStateAdmin(store.id)).state === "locked";

  // No seo_title set: build one from the store's own data only (no country or
  // product-type guesses — a store can sell anything, anywhere). Use the short
  // description when it keeps the title at a sensible length, else a neutral tag.
  const tagline = store.short_description?.trim();
  const title =
    store.seo_title ||
    (tagline && store.store_name.length + tagline.length + 3 <= 60
      ? `${store.store_name} – ${tagline}`
      : `${store.store_name} – Shop Online`);
  const description =
    store.seo_description ?? store.short_description ?? store.description ?? `Shop at ${store.store_name} – browse our latest products.`;

  return {
    title: {
      default: title,
      template: `%s | ${store.store_name}`,
    },
    description,
    metadataBase: new URL(baseUrl),
    // No canonical here: every page under the store inherits this layout, and
    // a store-level canonical told Google /shop, /checkout etc. were copies of
    // the home page. The home page and each indexable page set their own.
    ...(isOffline ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title,
      description,
      url: storeHomeUrl,
      siteName: store.store_name,
      images: store.banner_url
        ? [{ url: store.banner_url, alt: store.store_name }]
        : store.logo_url
          ? [{ url: store.logo_url, alt: store.store_name }]
          : [],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: store.banner_url ? [store.banner_url] : store.logo_url ? [store.logo_url] : [],
    },
  };
}

interface StoreLayoutProps {
  children: ReactNode;
  params: Promise<{ store_slug: string }>;
}

export default async function StoreLayout({
  children,
  params,
}: StoreLayoutProps) {
  const { store_slug } = await params;

  if (!store_slug) return null;

  const storeData = await getStoreBySlugFull(store_slug);
  if (!storeData) notFound();

  // Admin can take a store's storefront offline directly (stores.is_active),
  // independent of billing state.
  if (!storeData.is_active) {
    return <StoreOffline storeName={storeData.store_name} />;
  }

  // Storefront stays live through the trial and its grace period — only goes
  // offline once the grace period has fully lapsed with no payment.
  const [access, branding, settings, announcements, whatsapp, socialLinks] = await Promise.all([
    getStoreAccessStateAdmin(storeData.id),
    getStoreBranding(storeData.id),
    getStoreSettings(storeData.id),
    getActiveAnnouncements(storeData.id),
    getStoreWhatsApp(storeData.id, storeData.contact_phone),
    getStoreSocialLinks(storeData.id),
  ]);
  if (access.state === "locked") {
    return <StoreOffline storeName={storeData.store_name} />;
  }

  const palette = branding?.theme_palette && isBrandPalette(branding.theme_palette) ? branding.theme_palette : null;
  const themeVars = deriveStoreThemeVars(palette);
  const themeCss = palette ? buildStoreThemeCss(storeData.id, themeVars) : "";

  // The announcement bar rotates through every active row from the
  // Announcements manager and, on top of those, an auto-composed
  // free-shipping line when the store has a threshold set — that number can
  // never go stale relative to the real setting (see AnnouncementBar.tsx).
  // Resolved here (not just inside the component) so StoreHeader's
  // fixed-position offset is correct on first paint.
  const hasFreeShipping = !!settings?.free_shipping_threshold && settings.free_shipping_threshold > 0;
  const showAnnouncement = announcements.length > 0 || hasFreeShipping;

  // Organization structured data — tells Google this store is a distinct,
  // named seller (not just a page on Shei Hoise) so it can surface the store
  // itself for brand and category searches.
  const storeHomeUrl = await storeUrl(store_slug);
  const sameAs = socialLinks.map((link) => link.url);

  const storeJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: storeData.store_name,
    url: storeHomeUrl,
    logo: storeData.logo_url ?? undefined,
    image: storeData.banner_url ?? storeData.logo_url ?? undefined,
    description: storeData.seo_description ?? storeData.short_description ?? storeData.description ?? undefined,
    ...(sameAs.length ? { sameAs } : {}),
    ...(storeData.contact_email || storeData.contact_phone
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            email: storeData.contact_email ?? undefined,
            telephone: storeData.contact_phone ?? undefined,
            contactType: "customer service",
          },
        }
      : {}),
  };

  return (
    <StoreDomainMode ownDomain={isOwnDomainMode()}>
    <div
      className="min-h-screen flex flex-col bg-background text-foreground"
      data-store-theme={palette ? storeData.id : undefined}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(storeJsonLd) }}
      />
      {themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}
      {storeData.facebook_pixel_id && (
        <FacebookPixelScript pixelId={storeData.facebook_pixel_id} storeSlug={store_slug} />
      )}
      {storeData.google_tag && (
        <GoogleTagScript
          analyticsId={storeData.google_tag.analyticsId}
          adsId={storeData.google_tag.adsId}
          adsPurchaseLabel={storeData.google_tag.adsPurchaseLabel}
        />
      )}
      {showAnnouncement && (
        <AnnouncementBar
          announcements={announcements.map((a) => a.text)}
          freeShippingThreshold={settings?.free_shipping_threshold ?? null}
        />
      )}
      <StoreHeader storeSlug={store_slug} hasAnnouncement={showAnnouncement} />
      <main className="grow">
        {children}
      </main>
      <PayReminder storeSlug={store_slug} />
      <WhatsAppChatButton phone={whatsapp.phone} storeName={storeData.store_name} />
      <StoreFooter
        storeLogo={storeData.logo_url}
        storeName={storeData.store_name}
        storeSlug={store_slug}
        storeId={storeData.id}
        brandName={footerContent.brand.name}
        bottomLinks={footerContent.bottomLinksStore(store_slug)}
        contactEmail={storeData.contact_email ?? undefined}
        contactPhone={storeData.contact_phone ?? undefined}
        contactAddress={storeData.business_address ?? undefined}
        aboutLink={`${storeBase(store_slug)}/about-us`}
        socialLinks={socialLinks}
      />
    </div>
    </StoreDomainMode>
  );
}

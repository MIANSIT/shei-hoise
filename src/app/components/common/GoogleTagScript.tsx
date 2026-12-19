import Script from "next/script";
import { ADS_ID_PATTERN, ADS_LABEL_PATTERN, GA_ID_PATTERN } from "@/lib/utils/googleTagIds";

interface GoogleTagScriptProps {
  analyticsId: string | null;
  adsId: string | null;
  adsPurchaseLabel: string | null;
}

/**
 * Loads one shop's own Google tag (GA4 and/or Google Ads) on its storefront.
 * Only IDs reach this component and each is checked again here, so nothing the owner typed is
 * ever written into the page as code.
 *
 * Two parts: a tiny inline setup (afterInteractive) that queues calls on dataLayer and tells
 * sendGoogleTagEvent which tags to send to, and the gtag.js library itself (lazyOnload, after the
 * page is idle). Events fired before the library arrives wait in the queue. GA4 sends page views
 * itself, including client-side navigations (enhanced measurement), so none are sent from here.
 */
export function GoogleTagScript({ analyticsId, adsId, adsPurchaseLabel }: GoogleTagScriptProps) {
  const ga = analyticsId && GA_ID_PATTERN.test(analyticsId) ? analyticsId : null;
  const ads = adsId && ADS_ID_PATTERN.test(adsId) ? adsId : null;
  const tags = [ga, ads].filter((id): id is string => id !== null);
  if (tags.length === 0) return null;

  const adsPurchase =
    ads && adsPurchaseLabel && ADS_LABEL_PATTERN.test(adsPurchaseLabel) ? `${ads}/${adsPurchaseLabel}` : null;

  const setup = [
    "window.dataLayer=window.dataLayer||[];",
    "window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};",
    "gtag('js',new Date());",
    ...tags.map((id) => `gtag('config',${JSON.stringify(id)});`),
    `window.shGoogleTag=${JSON.stringify({ sendTo: tags, adsPurchase })};`,
  ].join("");

  return (
    <>
      <Script id={`google-tag-setup-${tags.join("-")}`} strategy="afterInteractive">
        {setup}
      </Script>
      <Script
        id={`google-tag-lib-${tags[0]}`}
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags[0])}`}
        strategy="lazyOnload"
      />
    </>
  );
}

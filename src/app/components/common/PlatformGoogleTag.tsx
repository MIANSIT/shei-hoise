"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

const PLATFORM_TAG_ID = "G-HKCNM7ZZPS";

/**
 * Top-level folders of src/app that are Shei Hoise's own pages. Any other first path segment is a
 * shop (src/app/[store_slug]), and shop pages carry only that shop's own Google tag.
 * Add new top-level platform pages here, or they go untracked (nothing breaks).
 */
const PLATFORM_SEGMENTS: ReadonlySet<string> = new Set([
  "about",
  "admin-login",
  "auth",
  "contact-us",
  "dashboard",
  "facebook-sellers",
  "help-center",
  "login",
  "onboarding",
  "privacy-policy",
  "sign-up",
  "stores",
  "terms-and-conditions",
]);

/** True for Shei Hoise's own pages (home, dashboard, sign-up…); false for shop storefronts. */
function isPlatformPath(pathname: string): boolean {
  const first = pathname.split("/")[1] ?? "";
  return first === "" || PLATFORM_SEGMENTS.has(first);
}

/**
 * Shei Hoise's own Google tag, on platform pages only.
 * lazyOnload: loads once the browser is idle after the load event. afterInteractive ran gtag
 * (~100ms + a ~75ms timer task at 4x CPU throttle) during hydration, right when visitors first tap.
 * The inline dataLayer queue records everything until the library arrives.
 */
export function PlatformGoogleTag() {
  const pathname = usePathname();
  if (!isPlatformPath(pathname ?? "/")) return null;

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${PLATFORM_TAG_ID}`} strategy="lazyOnload" />
      <Script id="google-analytics" strategy="lazyOnload">
        {`
          window.dataLayer = window.dataLayer || [];
          window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
          gtag('js', new Date());
          gtag('config', '${PLATFORM_TAG_ID}');
        `}
      </Script>
    </>
  );
}

import Link from "next/link";
import type { LinkProps as AppRouterLinkProps } from "next/dist/client/app-dir/link";
import type { ComponentProps, ComponentType } from "react";

// `next/link` publishes the Pages Router types, but in the App Router Next
// aliases it at build time to the app-dir Link (see create-compiler-aliases in
// next/dist/build), which accepts `unstable_dynamicOnHover`. Type-only
// import: nothing from the internal path reaches the bundle.
type PublicLinkProps = ComponentProps<typeof Link>;
const AppLink = Link as unknown as ComponentType<
  PublicLinkProps & Pick<AppRouterLinkProps, "unstable_dynamicOnHover">
>;

type HoverPrefetchLinkProps = Omit<PublicLinkProps, "prefetch">;

/**
 * A `next/link` that fully prefetches its page when the shopper hovers it
 * (or touches it, on phones).
 *
 * Every storefront route is dynamic and none has a `loading.tsx`, so the
 * default viewport prefetch fetches almost nothing for them and a click
 * waits on a full server round trip. Upgrading to a full prefetch on hover
 * means the page is usually ready by the time the click lands.
 *
 * Each hover renders the target page on the server, so use this for links a
 * shopper is likely to follow — product cards, main navigation — not for
 * every link on the page. `unstable_dynamicOnHover` is a Next.js unstable
 * API; keeping it in this one component means a rename is a one-line fix.
 */
export function HoverPrefetchLink(props: HoverPrefetchLinkProps) {
  return <AppLink {...props} unstable_dynamicOnHover />;
}

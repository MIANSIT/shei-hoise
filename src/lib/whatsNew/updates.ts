/**
 * The "What's new" notes shown once to each store owner on the dashboard.
 * Add a line here for every real new feature; the words live in translations.ts (group `whatsNew`, same id).
 * Safe to import from server and client code: no React in this file.
 */
export interface WhatsNewUpdate {
  /** Never change an id after it ships: it is what remembers that an owner has seen the note. */
  id: WhatsNewId;
  /** Owners whose shop was created after this day do not see the note: it is not new to them. */
  releasedAt: string;
  /** Plan feature the shop needs. A shop without it never sees the note. */
  requiredFeature?: string;
  /** Where the "Open" button goes. */
  href: string;
}

export type WhatsNewId = "onlinePayment" | "googleTag" | "bulkDiscount" | "membershipNumber" | "homeRing" | "togetherSets";

export const WHATS_NEW_UPDATES: readonly WhatsNewUpdate[] = [
  { id: "onlinePayment", releasedAt: "2026-12-18", requiredFeature: "online_payment", href: "/dashboard/online-payment" },
  // Every plan has this, so no requiredFeature.
  { id: "googleTag", releasedAt: "2026-12-19", href: "/dashboard/store-management#google-analytics" },
  { id: "bulkDiscount", releasedAt: "2026-12-20", href: "/dashboard/products" },
  { id: "membershipNumber", releasedAt: "2026-12-21", requiredFeature: "customer_membership", href: "/dashboard/memberships" },
  { id: "homeRing", releasedAt: "2026-12-22", requiredFeature: "storefront_design", href: "/dashboard/hero-slides" },
  // Every plan has coupons, so no requiredFeature.
  { id: "togetherSets", releasedAt: "2026-12-22", href: "/dashboard/marketing/better-together" },
];

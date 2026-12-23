/**
 * Plan flag that turns the dashboard into the bare essentials: Orders, Products and Customers.
 * Unlike the other plan flags it takes pages away, so a plan without it (and a shop with no
 * subscription record) keeps the full dashboard. Set on the Free plan from the admin panel.
 */
export const ESSENTIALS_FEATURE = "essentials_only";

/** Where an essentials shop lands, since it has no dashboard overview. */
export const ESSENTIALS_HOME = "/dashboard/orders";

interface PlanCheckable {
  plan: { features?: Record<string, unknown> | null } | null;
}

/** The three tabs. Every other page is a switch on the plan (see PAGE_SWITCHES). */
const ESSENTIALS_TABS: readonly RegExp[] = [
  /^\/dashboard\/orders$/,
  /^\/dashboard\/orders\/create-order$/,
  /^\/dashboard\/orders\/edit-order\/[^/]+$/,
  /^\/dashboard\/products$/,
  /^\/dashboard\/products\/add-product$/,
  /^\/dashboard\/products\/edit-product\/[^/]+$/,
  /^\/dashboard\/products\/category$/,
  /^\/dashboard\/customers$/,
  /^\/dashboard\/customers\/create-customer$/,
];

/** Reachable but never a menu tab: the owner's own account, the plan, and the one-time shop setup. */
const ACCOUNT_ROUTES: readonly RegExp[] = [
  /^\/dashboard\/subscription(\/.*)?$/,
  /^\/dashboard\/admin-profile$/,
  /^\/dashboard\/change-password$/,
  /^\/dashboard\/complete-setup$/,
];

/**
 * Every other dashboard page, and the plan switch that opens it for an essentials shop.
 * Most pages reuse the feature switch the page already checks; the page_* keys are new, one per page
 * that had no switch. A list means any one of them opens the page. A page not listed here stays locked.
 * Set on each plan in the admin panel; a missing key means off.
 */
const PAGE_SWITCHES: readonly { route: RegExp; feature: string | readonly string[] }[] = [
  { route: /^\/dashboard$/, feature: "page_dashboard" },
  { route: /^\/dashboard\/cod-settlements(\/.*)?$/, feature: "page_cod_settlements" },
  { route: /^\/dashboard\/orders\/online-payments(\/.*)?$/, feature: "online_payment" },
  { route: /^\/dashboard\/online-payment(\/.*)?$/, feature: "online_payment" },
  { route: /^\/dashboard\/orders\/quick-sale(\/.*)?$/, feature: "pos" },
  { route: /^\/dashboard\/products\/bundles(\/.*)?$/, feature: "page_bundles" },
  { route: /^\/dashboard\/products\/brands(\/.*)?$/, feature: "brands" },
  { route: /^\/dashboard\/products\/stocks-update(\/.*)?$/, feature: "page_stock_list" },
  { route: /^\/dashboard\/stock(\/.*)?$/, feature: "stock_management" },
  { route: /^\/dashboard\/stock-transfers(\/.*)?$/, feature: "multi_branch" },
  { route: /^\/dashboard\/branches(\/.*)?$/, feature: "multi_branch" },
  { route: /^\/dashboard\/memberships(\/.*)?$/, feature: "customer_membership" },
  { route: /^\/dashboard\/customers\/dues(\/.*)?$/, feature: "page_customer_dues" },
  { route: /^\/dashboard\/reviews(\/.*)?$/, feature: "page_reviews" },
  { route: /^\/dashboard\/courier(\/.*)?$/, feature: "courier_tracking" },
  { route: /^\/dashboard\/financial\/money(\/.*)?$/, feature: "money_tracker" },
  { route: /^\/dashboard\/balance-sheet(\/.*)?$/, feature: "balance_sheet" },
  { route: /^\/dashboard\/financial\/investor-money(\/.*)?$/, feature: ["opening_cash", "investor_money"] },
  { route: /^\/dashboard\/expense(\/.*)?$/, feature: "page_expenses" },
  { route: /^\/dashboard\/reports(\/.*)?$/, feature: "page_reports" },
  { route: /^\/dashboard\/(vendors|vendor-orders|vendor-settlements)(\/.*)?$/, feature: "vendor_flow" },
  { route: /^\/dashboard\/(storefront-design|hero-slides|promo-banners|announcements)(\/.*)?$/, feature: "storefront_design" },
  { route: /^\/dashboard\/marketing\/coupons(\/.*)?$/, feature: "page_coupons" },
  { route: /^\/dashboard\/pixel-analytics(\/.*)?$/, feature: "meta_pixel" },
  { route: /^\/dashboard\/store-seo(\/.*)?$/, feature: "seo_tools" },
  { route: /^\/dashboard\/social-media(\/.*)?$/, feature: "page_social" },
  { route: /^\/dashboard\/store-management(\/.*)?$/, feature: "page_store_management" },
  { route: /^\/dashboard\/shipping-Management(\/.*)?$/, feature: "page_shipping" },
  { route: /^\/dashboard\/custom-domain(\/.*)?$/, feature: "custom_domain" },
  { route: /^\/dashboard\/(staff|activity)(\/.*)?$/, feature: "staff_accounts" },
];

/** The plan's feature switches, as stored on the plan. */
export type PlanFeatureFlags = Readonly<Record<string, unknown>>;

/** @returns true when the plan has this switch, or any one of a list, turned on */
function switchedOn(features: PlanFeatureFlags, feature: string | readonly string[]): boolean {
  const keys = typeof feature === "string" ? [feature] : feature;
  return keys.some((key) => features[key] === true);
}

function normalise(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

/** @returns true when the shop's plan only includes Orders, Products and Customers */
export function isEssentialsPlan(subscription: PlanCheckable | null): boolean {
  return subscription?.plan?.features?.[ESSENTIALS_FEATURE] === true;
}

/** @returns true when an essentials shop sees this link in its menu */
export function isEssentialsTab(pathname: string): boolean {
  const path = normalise(pathname);
  return ESSENTIALS_TABS.some((route) => route.test(path));
}

/**
 * @param features the plan's feature switches; without them only the core tabs and account pages count as open
 * @returns true when an essentials shop may open this page
 */
export function isEssentialsRoute(pathname: string, features: PlanFeatureFlags = {}): boolean {
  const path = normalise(pathname);
  if (isEssentialsTab(path) || ACCOUNT_ROUTES.some((route) => route.test(path))) return true;
  const page = PAGE_SWITCHES.find((entry) => entry.route.test(path));
  return !!page && switchedOn(features, page.feature);
}

/** @returns true when the plan has the "Generate Order Link" switch on (that page lives outside /dashboard) */
export function hasOrderLinkPage(features: PlanFeatureFlags): boolean {
  return features.page_order_link === true;
}

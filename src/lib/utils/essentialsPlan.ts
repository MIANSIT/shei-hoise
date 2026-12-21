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

/** The three tabs. Anything else under these sections (Quick Sale, bundles, dues...) is not included. */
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

/** @returns true when an essentials shop may open this page */
export function isEssentialsRoute(pathname: string): boolean {
  const path = normalise(pathname);
  return isEssentialsTab(path) || ACCOUNT_ROUTES.some((route) => route.test(path));
}

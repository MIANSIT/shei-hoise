import { sideMenu, type MenuItem } from "@/lib/menu";
import { ESSENTIALS_FEATURE, isEssentialsRoute, type PlanFeatureFlags } from "@/lib/utils/essentialsPlan";
import { isCustomPriced } from "@/lib/utils/customPricing";
import type { PublicPlan } from "@/lib/queries/subscription/getPublicPlans";

type PlanFeatures = Record<string, unknown>;

/** A menu page an essentials shop can see but not open. */
export interface LockedPage {
  item: MenuItem;
  /** The menu group it sits in, or the item itself when it is a top-level link. */
  group: MenuItem;
}

/**
 * Whether a plan includes what a menu node needs. Nodes with no plan flag come with every full plan.
 * @returns true when the plan would unlock the node
 */
export function planUnlocks(node: MenuItem, features: PlanFeatures): boolean {
  return (
    (!node.requiredFeature || features[node.requiredFeature] === true) &&
    (!node.requiredAnyFeature || node.requiredAnyFeature.some((key) => features[key] === true))
  );
}

/**
 * @param features the shop's plan switches; a page its plan switches on is not locked
 * @returns true when an essentials shop sees this dashboard link with a lock
 */
export function isLockedLink(href: string, features: PlanFeatureFlags = {}): boolean {
  return href.startsWith("/dashboard") && !isEssentialsRoute(href, features);
}

/**
 * Finds the locked menu page a URL belongs to, so a sub-page (a bundle's edit form) is named after its section.
 * @returns the closest match, or null when the URL is under no locked menu page
 */
export function findLockedPage(pathname: string, features: PlanFeatureFlags = {}): LockedPage | null {
  const path = pathname.replace(/\/+$/, "");
  let best: LockedPage | null = null;

  for (const group of sideMenu) {
    for (const item of group.children ?? [group]) {
      const href = item.href;
      if (!href || !isLockedLink(href, features)) continue;
      // Every dashboard URL starts with /dashboard, so the overview only matches itself.
      const matches = path === href || (href !== "/dashboard" && path.startsWith(`${href}/`));
      if (matches && href.length > (best?.item.href?.length ?? 0)) best = { item, group };
    }
  }
  return best;
}

/** @returns true when this plan opens the page: a full plan has every page its features allow, a Free-style plan only those it switches on */
function planOpensPage(plan: PublicPlan, page: LockedPage, pathname: string): boolean {
  const raw = plan.features;
  const flags: PlanFeatureFlags =
    raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as PlanFeatureFlags) : {};
  if (flags[ESSENTIALS_FEATURE] === true) return isEssentialsRoute(pathname, flags);
  return planUnlocks(page.group, flags) && planUnlocks(page.item, flags);
}

/** @returns every paid plan that opens the page, cheapest first; a plan priced per shop (Enterprise) comes last */
export function findUnlockingPlans(plans: readonly PublicPlan[], page: LockedPage, pathname: string): PublicPlan[] {
  return plans
    .filter((plan) => plan.is_public && (isCustomPriced(plan) || plan.price_monthly > 0))
    .filter((plan) => planOpensPage(plan, page, pathname))
    .sort((a, b) => {
      const custom = Number(isCustomPriced(a)) - Number(isCustomPriced(b));
      return custom !== 0 ? custom : a.price_monthly - b.price_monthly;
    });
}

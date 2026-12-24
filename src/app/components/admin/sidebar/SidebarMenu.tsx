"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Menu } from "antd";
import type { MenuProps } from "antd";
import { Lock, Truck } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { sideMenu, MenuItem } from "@/lib/menu";
import { LucideIcon } from "@/lib/LucideIcon";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { getDeliveryCouriers } from "@/lib/queries/deliveryCouriers/getDeliveryCouriers";
import type { DeliveryCourier } from "@/lib/types/store/store";
import {
  getStoreSubscription,
  type StoreSubscription,
} from "@/lib/queries/subscription/getStoreSubscription";
import { hasFeature } from "@/lib/utils/planFeatures";
import { getStoreBySlugWithLogo } from "@/lib/queries/stores/getStoreBySlugWithLogo";
import { onStoreSetupCompleted } from "@/lib/utils/storeSetupEvent";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { routeRequirement } from "@/lib/permissions/routes";
import { useIsEssentialsPlan, usePlanFeatureFlags } from "@/lib/context/EssentialsPlanContext";
import { hasOrderLinkPage } from "@/lib/utils/essentialsPlan";
import { planFeatureFlags, usePublicPlans } from "@/lib/hook/useProPlan";
import { findUnlockingPlans, isLockedLink, planUnlocks } from "@/lib/utils/lockedFeatures";
import type { PublicPlan } from "@/lib/queries/subscription/getPublicPlans";

interface SidebarMenuProps {
  themeMode: "light" | "dark";
  storeSlug?: string | null;
  isMobile?: boolean;
  onMobileMenuClick?: () => void;
}

/** Adds a lock to the links a Free shop can see but not open. */
interface ResolvedMenuItem extends MenuItem {
  locked?: boolean;
  /** Set when the same group appears in more than one plan section, so each needs its own key. */
  menuKey?: string;
  children?: ResolvedMenuItem[];
}

/** One block of the sidebar: what the shop can open, or what one higher plan would unlock. */
interface MenuSection {
  /** null for the open links, and for locked links while the plan list is still loading. */
  plan: PublicPlan | null;
  items: ResolvedMenuItem[];
}

/**
 * Orders a Free shop's menu by plan: its open links first, then the locked ones under the
 * cheapest plan that opens them (Gold before Pro). A group is repeated in each section
 * where it has links.
 */
function sectionByPlan(menu: ResolvedMenuItem[], plans: readonly PublicPlan[]): MenuSection[] {
  const open: ResolvedMenuItem[] = [];
  const locked = new Map<string, MenuSection & { rank: number }>();

  const sectionFor = (group: MenuItem, item: ResolvedMenuItem) => {
    const plan = item.href ? findUnlockingPlans(plans, { group, item }, item.href)[0] ?? null : null;
    const id = plan?.id ?? "other";
    let section = locked.get(id);
    if (!section) {
      // Custom-priced plans have no monthly price to rank by, so they and unknown ones go last.
      section = { plan, items: [], rank: plan && plan.price_monthly > 0 ? plan.price_monthly : Number.MAX_SAFE_INTEGER };
      locked.set(id, section);
    }
    return { id, section };
  };

  for (const item of menu) {
    if (!item.children) {
      if (item.locked) sectionFor(item, item).section.items.push(item);
      else open.push(item);
      continue;
    }
    const openChildren = item.children.filter((child) => !child.locked);
    if (openChildren.length > 0) open.push({ ...item, children: openChildren, locked: false });

    const byPlan = new Map<string, { section: MenuSection; children: ResolvedMenuItem[] }>();
    for (const child of item.children.filter((c) => c.locked)) {
      const { id, section } = sectionFor(item, child);
      const entry = byPlan.get(id) ?? { section, children: [] };
      entry.children.push(child);
      byPlan.set(id, entry);
    }
    byPlan.forEach(({ section, children }, id) =>
      section.items.push({ ...item, menuKey: `${id}:${item.title}`, children, locked: true }),
    );
  }

  return [{ plan: null, items: open }, ...[...locked.values()].sort((a, b) => a.rank - b.rank)];
}

type AntdMenuItem = Required<MenuProps>["items"][number];

function renderIcon(
  IconComponent?: React.ComponentType<React.SVGProps<SVGSVGElement>>,
) {
  return IconComponent ? <LucideIcon icon={IconComponent} /> : null;
}

function renderLabel(item: ResolvedMenuItem, label: string, lockedLabel: string): React.ReactNode {
  if (!item.locked) return <span title={label}>{label}</span>;
  return (
    <span title={`${label} (${lockedLabel})`} className="inline-flex max-w-full items-center gap-1.5 align-middle opacity-70">
      <span className="truncate">{label}</span>
      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">{lockedLabel}</span>
    </span>
  );
}

function mapMenuItem(
  item: ResolvedMenuItem,
  labelFor: (item: MenuItem) => string,
  lockedLabel: string,
  storeSlug?: string | null,
  onMobileMenuClick?: () => void,
): AntdMenuItem {
  const icon = renderIcon(item.icon);

  if (item.children?.length) {
    const children: AntdMenuItem[] = item.children.map((child) => {
      if (child.title === "Generate Order Link" && storeSlug) {
        return {
          key: `/${storeSlug}/generate-orders-link`,
          label: labelFor(child),
          title: labelFor(child),
          onClick: (e) => {
            e.domEvent.stopPropagation();
            window.open(`/${storeSlug}/generate-orders-link`, "_blank");
            onMobileMenuClick?.();
          },
        };
      }

      return {
        // Sub-pages are plain text: only the top-level groups carry an icon.
        key: child.href || child.title,
        // title: the full name on hover, in case a long label is still cut off.
        label: renderLabel(child, labelFor(child), lockedLabel),
      };
    });

    return {
      key: item.menuKey ?? item.title,
      icon,
      label: renderLabel(item, labelFor(item), lockedLabel),
      children,
    };
  }

  return {
    key: item.href || item.title,
    icon,
    label: renderLabel(item, labelFor(item), lockedLabel),
  };
}

export default function SidebarMenu({
  storeSlug,
  isMobile = false,
  onMobileMenuClick,
}: SidebarMenuProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslation();
  const { storeId } = useCurrentUser();
  const { can, isOwner, loading: permissionsLoading } = usePermissions();
  const isEssentials = useIsEssentialsPlan();
  const ownFeatures = usePlanFeatureFlags();
  const { plans } = usePublicPlans(isEssentials);
  const proPlan = useMemo(() => plans.find((plan) => plan.slug === "pro") ?? null, [plans]);

  const [couriers, setCouriers] = useState<DeliveryCourier[]>([]);
  const [subscription, setSubscription] = useState<StoreSubscription | null>(null);
  const [setupCompleted, setSetupCompleted] = useState(false);

  useEffect(() => {
    if (!storeId) return;
    getDeliveryCouriers(storeId).then(setCouriers);
    getStoreSubscription(storeId).then(setSubscription);
  }, [storeId]);

  useEffect(() => {
    if (!storeSlug) return;
    getStoreBySlugWithLogo(storeSlug).then((store) => {
      setSetupCompleted(!!store?.setup_completed_at);
    });
  }, [storeSlug]);

  // The wizard that finishes setup lives on a different route than the
  // sidebar (which stays mounted across dashboard navigations), so react to
  // the broadcast instead of only relying on the fetch above ever re-running.
  useEffect(() => onStoreSetupCompleted(() => setSetupCompleted(true)), []);

  const courierHref = (courier: DeliveryCourier): string => {
    if (courier.type === "pathao") return "/dashboard/courier/pathao";
    if (courier.type === "steadfast") return "/dashboard/courier/steadfast";
    if (courier.type === "paperfly") return "/dashboard/courier/paperfly";
    return `/dashboard/courier/manual/${courier.id}`;
  };

  // Same static sideMenu, except the "Courier" node's Pathao/Steadfast/custom
  // children are DB-driven — no courier name is hardcoded here, only the
  // fixed "Delivery Courier" management link stays static. Most gated
  // features (Pixel Analytics, Financial, Courier) keep their nav link
  // visible regardless of plan — entitlement is enforced by each page
  // (FeatureLocked), not by hiding the link. "Vendors" is the one exception:
  // items with requiredFeature set are filtered out of the sidebar entirely
  // when the store's plan doesn't include that feature.
  //
  // Staff additionally only see links their role allows (see
  // src/lib/permissions/routes.ts); a group left with no links is dropped.
  // StaffAccessGuard in the dashboard layout is what actually blocks a page.
  const sections = useMemo<MenuSection[]>(() => {
    if (permissionsLoading) return [];

    const proFeatures = planFeatureFlags(proPlan);

    // A node needs its plan feature, or any one of several; with none set it always shows.
    // An essentials shop also sees what Pro would unlock, with a lock on it (withLocks below).
    const hasRequiredFeatures = (item: MenuItem): boolean =>
      isEssentials ? planUnlocks(item, proFeatures) || planUnlocks(item, ownFeatures) :
      (!item.requiredFeature || hasFeature(subscription, item.requiredFeature)) &&
      (!item.requiredAnyFeature || item.requiredAnyFeature.some((key) => hasFeature(subscription, key)));

    const isAllowed = (item: MenuItem): boolean => {
      // The public order-link page has no locked screen to show, so essentials plans leave it out.
      if (isEssentials && item.href && !item.href.startsWith("/dashboard") && !hasOrderLinkPage(ownFeatures)) return false;
      if (isOwner) return true;
      if (item.ownerOnly) return false;
      if (!item.href) return true;
      // Opens the public order-link generator; only useful to someone who can add orders.
      if (!item.href.startsWith("/dashboard")) return can("orders.add");
      const requirement = routeRequirement(item.href);
      if (requirement === "owner") return false;
      if (requirement === "any") return true;
      return can(requirement);
    };

    const withLocks = (item: MenuItem): ResolvedMenuItem => {
      if (!isEssentials) return item;
      if (!item.children) return { ...item, locked: !!item.href && isLockedLink(item.href, ownFeatures) };
      const children = item.children.map(withLocks);
      return { ...item, children, locked: children.every((child) => child.locked) };
    };

    const menu = sideMenu
      .filter((item) => hasRequiredFeatures(item))
      .filter((item) => !item.hideWhenSetupComplete || (!setupCompleted && isOwner))
      .filter(isAllowed)
      .map((item) =>
        item.children
          ? {
              ...item,
              children: item.children.filter(
                (child) =>
                  hasRequiredFeatures(child) &&
                  isAllowed(child),
              ),
            }
          : item,
      )
      .map((item) => {
        // A Free shop has no courier pages to open, so it only sees the one locked courier link.
        if (item.title !== "Courier" || !item.children || isEssentials) return item;
        return {
          ...item,
          children: [
            ...couriers
              .map((courier) => ({
                title: courier.name,
                href: courierHref(courier),
                icon: Truck,
              }))
              .filter(isAllowed),
            ...item.children,
          ],
        };
      })
      .filter((item) => !item.children || item.children.length > 0)
      .map(withLocks);

    return isEssentials ? sectionByPlan(menu, plans) : [{ plan: null, items: menu }];
  }, [couriers, subscription, setupCompleted, permissionsLoading, isOwner, can, isEssentials, plans, proPlan, ownFeatures]);

  const resolvedMenu = useMemo(() => sections.flatMap((section) => section.items), [sections]);

  // Courier children come from the DB (Pathao, Steadfast, custom names);
  // the two built-in ones get their translated card titles.
  const courierLabels: Record<string, string> = {
    Pathao: t.admin.pathaoCardTitle,
    Steadfast: t.admin.steadfastCardTitle,
    Paperfly: t.admin.paperflyCardTitle,
  };
  const labelFor = (item: MenuItem): string =>
    item.labelKey ? t.admin[item.labelKey] : courierLabels[item.title] ?? item.title;

  const items = useMemo(
    () =>
      sections.flatMap(({ plan, items: sectionItems }): AntdMenuItem[] => {
        const lockedLabel = t.admin.menuLockedPlan.replace("{plan}", plan?.name ?? "Pro");
        const mapped = sectionItems.map((i) => mapMenuItem(i, labelFor, lockedLabel, storeSlug, onMobileMenuClick));
        return plan ? [{ type: "group", key: `plan:${plan.id}`, label: <span className="font-bold text-foreground">{plan.name}</span>, children: mapped }] : mapped;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sections, storeSlug, onMobileMenuClick, t],
  );

  const defaultOpenKeys = useMemo(() => {
    const keys: string[] = [];
    resolvedMenu.forEach((menu) => {
      if (menu.children?.some((child) => child.href === pathname)) {
        keys.push(menu.menuKey ?? menu.title);
      }
    });
    return keys;
  }, [resolvedMenu, pathname]);

  const handleClick: MenuProps["onClick"] = (e) => {
    if (e.key.includes("generate-orders-link")) {
      return;
    }

    const flatten = resolvedMenu.flatMap((i) => i.children || [i]);
    const clicked = flatten.find((i) => i.href === e.key);
    if (clicked?.href) {
      router.push(clicked.href);
      if (isMobile && onMobileMenuClick) {
        onMobileMenuClick();
      }
    }
  };

  return (
    <Menu
      mode="inline"
      // Default 24px per level indents sub-items 48px, leaving little room for the label.
      inlineIndent={16}
      selectedKeys={[pathname]}
      defaultOpenKeys={defaultOpenKeys}
      items={items}
      onClick={handleClick}
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        borderRight: 0,
        background: "transparent",
      }}
    />
  );
}

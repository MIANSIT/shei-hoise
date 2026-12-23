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
import { planFeatureFlags, useProPlan } from "@/lib/hook/useProPlan";
import { isLockedLink, planUnlocks } from "@/lib/utils/lockedFeatures";

interface SidebarMenuProps {
  themeMode: "light" | "dark";
  storeSlug?: string | null;
  isMobile?: boolean;
  onMobileMenuClick?: () => void;
}

/** Adds a lock to the links a Free shop can see but not open. */
interface ResolvedMenuItem extends MenuItem {
  locked?: boolean;
  children?: ResolvedMenuItem[];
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
      key: item.title,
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
  const { plan: proPlan } = useProPlan(isEssentials);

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
  const resolvedMenu = useMemo<ResolvedMenuItem[]>(() => {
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

    return sideMenu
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
  }, [couriers, subscription, setupCompleted, permissionsLoading, isOwner, can, isEssentials, proPlan, ownFeatures]);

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
    () => resolvedMenu.map((i) => mapMenuItem(i, labelFor, t.admin.menuLockedPro, storeSlug, onMobileMenuClick)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resolvedMenu, storeSlug, onMobileMenuClick, t],
  );

  const defaultOpenKeys = useMemo(() => {
    const keys: string[] = [];
    resolvedMenu.forEach((menu) => {
      if (menu.children?.some((child) => child.href === pathname)) {
        keys.push(menu.title);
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

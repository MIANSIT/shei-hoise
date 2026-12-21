"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Package, Plus, ShoppingCart, User } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { routeRequirement } from "@/lib/permissions/routes";
import { useIsEssentialsPlan } from "@/lib/context/EssentialsPlanContext";
import { useNewButtonTarget } from "@/lib/hook/useNewButtonTarget";

interface MobileBottomNavProps {
  /** Opens the full menu drawer (the "More" tab). */
  onOpenMenu: () => void;
}

interface NavLink {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Exact match only (the Home tab) instead of "starts with". */
  exact?: boolean;
}

/**
 * Phone-only tab bar for the dashboard: the four places an owner opens all
 * day (Home, Orders, Products and a raised "New order" button), plus "More",
 * which opens the full menu. Staff only see the tabs their role allows, using
 * the same per-page rules as the sidebar. Essentials plans have no Home, so
 * they get Customers instead.
 */
export default function MobileBottomNav({ onOpenMenu }: MobileBottomNavProps) {
  const t = useTranslation();
  const pathname = usePathname();
  const { can, isOwner } = usePermissions();
  const isEssentials = useIsEssentialsPlan();
  // The centre button follows the choice made in the menu: New Order or Quick Sale.
  const newButton = useNewButtonTarget();

  const allowed = (href: string): boolean => {
    if (isOwner) return true;
    const requirement = routeRequirement(href);
    if (requirement === "owner") return false;
    return requirement === "any" || can(requirement);
  };

  const isActive = (link: NavLink): boolean =>
    link.exact ? pathname === link.href : pathname.startsWith(link.href);

  const home: NavLink = { href: "/dashboard", label: t.admin.menuDashboard, icon: Home, exact: true };
  const customers: NavLink = { href: "/dashboard/customers", label: t.admin.menuUsers, icon: User };

  const links: NavLink[] = [
    ...(isEssentials ? [] : [home]),
    { href: "/dashboard/orders", label: t.admin.menuOrders, icon: ShoppingCart },
    { href: "/dashboard/products", label: t.admin.menuProducts, icon: Package },
    ...(isEssentials ? [customers] : []),
  ].filter((link) => allowed(link.href));

  const showNewOrder = newButton.show;

  const tabClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-semibold transition-colors ${
      active ? "text-primary" : "text-muted-foreground"
    }`;

  // Two tabs on the left of the raised button, the third and More on the right.
  const left = links.slice(0, 2);
  const right = links.slice(2);

  return (
    <nav
      aria-label={t.admin.menu}
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
    >
      <div className="flex items-stretch justify-around">
        {left.map((link) => (
          <Link key={link.href} href={link.href} className={`${tabClass(isActive(link))} flex-1`}>
            <link.icon className="h-5 w-5" />
            {link.label}
          </Link>
        ))}

        {showNewOrder && (
          <Link
            href={newButton.href}
            aria-label={newButton.label}
            className="flex flex-1 flex-col items-center justify-center text-[11px] font-semibold text-primary"
          >
            <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-card">
              <Plus className="h-6 w-6" />
            </span>
            {newButton.label}
          </Link>
        )}

        {right.map((link) => (
          <Link key={link.href} href={link.href} className={`${tabClass(isActive(link))} flex-1`}>
            <link.icon className="h-5 w-5" />
            {link.label}
          </Link>
        ))}

        <button type="button" onClick={onOpenMenu} className={`${tabClass(false)} flex-1`}>
          <LayoutGrid className="h-5 w-5" />
          {t.admin.menu}
        </button>
      </div>
    </nav>
  );
}

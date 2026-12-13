"use client";

import React from "react";
import { Layout, Dropdown } from "antd";
import { Plus, ChevronDown, Check, LogOut } from "lucide-react";
import SidebarMenu from "./SidebarMenu";
import { SidebarPlanCard } from "./SidebarPlanCard";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLogout } from "@/lib/hook/useLogout";
import { useNewButtonTarget } from "@/lib/hook/useNewButtonTarget";

const { Sider } = Layout;

interface SidebarProps {
  collapsed?: boolean;
  themeMode: "light" | "dark";
  isMobile?: boolean;
  onMobileMenuClick?: () => void; // Add this prop
}

export default function Sidebar({
  collapsed = false,
  themeMode,
  isMobile = false,
  onMobileMenuClick,
}: SidebarProps) {
  const { storeSlug } = useCurrentUser();
  const router = useRouter();
  const t = useTranslation();
  const { logout, loading: loggingOut } = useLogout();
  const {
    target: effectiveTarget,
    setTarget: chooseTarget,
    canOrder: canAddOrder,
    canQuickSale,
    show: showNewButton,
    href: newButtonHref,
    label: newButtonLabel,
  } = useNewButtonTarget();
  const newButtonMenu = {
    items: [
      { key: "order" as const, label: t.admin.menuCreateOrderTitle, disabled: !canAddOrder },
      { key: "quick-sale" as const, label: t.admin.menuQuickSaleTitle, disabled: !canQuickSale },
    ].map((item) => ({
      ...item,
      icon:
        effectiveTarget === item.key ? (
          <Check className="h-4 w-4" />
        ) : (
          <span className="inline-block h-4 w-4" />
        ),
    })),
    onClick: ({ key }: { key: string }) => {
      if (key === "order" || key === "quick-sale") chooseTarget(key);
    },
  };

  return (
    <Sider
      collapsible
      collapsed={collapsed}
      trigger={null}
      // antd's default 200px cut off nested labels ("Storefront Desi…",
      // "Announce…"), especially in Bangla.
      width={256}
      className="flex flex-col"
      style={{
        background: "var(--sidebar)",
        height: "100%",
      }}
    >
      <div className="flex flex-col flex-1 h-full min-h-0">
        {/* Top: the one action an owner repeats all day */}
        {showNewButton && (
          <div className="px-2 pt-3 pb-1">
            <div className="flex w-full overflow-hidden rounded-lg bg-primary shadow-sm">
              <button
                type="button"
                aria-label={newButtonLabel}
                onClick={() => {
                  router.push(newButtonHref);
                  onMobileMenuClick?.();
                }}
                className="flex flex-1 items-center justify-center gap-2 px-3 py-2.5 text-sm font-bold text-primary-foreground transition hover:bg-primary-hover active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                {!collapsed && newButtonLabel}
              </button>
              {!collapsed && canAddOrder && canQuickSale && (
                <Dropdown menu={newButtonMenu} trigger={["click"]}>
                  <button
                    type="button"
                    aria-label={t.admin.menuNewButtonChoose}
                    title={t.admin.menuNewButtonChoose}
                    className="flex items-center border-l border-primary-foreground/25 px-2 text-primary-foreground transition hover:bg-primary-hover"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </Dropdown>
              )}
            </div>
          </div>
        )}

        {/* Middle: Menu */}
        <SidebarMenu
          themeMode={themeMode}
          storeSlug={storeSlug}
          isMobile={isMobile}
          onMobileMenuClick={onMobileMenuClick} // Pass to SidebarMenu
        />

        {/* Bottom: plan and days left */}
        <div className="mt-auto pb-2">
          <SidebarPlanCard collapsed={collapsed} onNavigate={onMobileMenuClick} />
          <div className="px-2">
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              aria-label={t.admin.logout}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-red-50 hover:text-red-600 disabled:opacity-60 dark:hover:bg-red-950/30"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{t.admin.logout}</span>}
            </button>
          </div>
        </div>
      </div>
    </Sider>
  );
}

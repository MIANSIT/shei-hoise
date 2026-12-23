"use client";

import React, { useState, useEffect } from "react";
import { Dropdown, MenuProps, Spin } from "antd";
import { User, LogOut, Store, BadgeCheck, ExternalLink, KeyRound, Copy } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import {
  getStoreBySlugWithLogo,
  StoreWithLogo,
} from "@/lib/queries/stores/getStoreBySlugWithLogo";
import { useTranslation } from "@/lib/hook/useTranslation";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { useIsEssentialsPlan } from "@/lib/context/EssentialsPlanContext";
import { useLogout } from "@/lib/hook/useLogout";
import {
  getStoreSubscription,
  type StoreSubscription,
} from "@/lib/queries/subscription/getStoreSubscription";

export default function SidebarProfile() {
  const { user, storeSlug, storeId } = useCurrentUser();
  const router = useRouter();
  const notify = useSheiNotification();
  const t = useTranslation();
  const { access, isOwner } = usePermissions();
  const isEssentials = useIsEssentialsPlan();
  const { logout: handleLogout, loading: logoutLoading } = useLogout();
  const [store, setStore] = useState<StoreWithLogo | null>(null);
  const [storeLoading, setStoreLoading] = useState(false);
  const [subscription, setSubscription] = useState<StoreSubscription | null>(null);

  useEffect(() => {
    if (!storeId || !isOwner) return;
    let cancelled = false;
    getStoreSubscription(storeId)
      .then((s) => {
        if (!cancelled) setSubscription(s);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeId, isOwner]);

  // Fetch store data
  // storeLoading must not be a dependency: flipping it would re-run this
  // effect and refetch forever, making the logo blink until a click re-rendered.
  useEffect(() => {
    if (!storeSlug) return;

    let cancelled = false;
    setStoreLoading(true);
    getStoreBySlugWithLogo(storeSlug)
      .then((data) => {
        if (!cancelled) setStore(data);
      })
      .catch((err) => {
        console.error("Failed to fetch store:", err);
      })
      .finally(() => {
        if (!cancelled) setStoreLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  // Staff log in with a username; their auth email is an internal
  // placeholder, so show "username · role" instead.
  const subtitle =
    access?.kind === "staff" ? `${access.username} · ${access.roleName}` : user?.email;

  // Profile and store management are owner-only pages.
  const ownerItems: NonNullable<MenuProps["items"]> = isOwner
    ? [
        {
          key: "profile",
          icon: <User className="w-4 h-4" />,
          label: <span className="text-sm font-medium">{t.admin.profileMenuItem}</span>,
          onClick: () => router.push("/dashboard/admin-profile"),
          className: "!py-2",
        },
        {
          key: "subscription",
          icon: <BadgeCheck className="w-4 h-4" />,
          label: (
            <span className="flex items-center justify-between gap-3 text-sm font-medium">
              {t.admin.profileSubscriptionItem}
              {subscription?.plan?.name && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                  {subscription.plan.name}
                </span>
              )}
            </span>
          ),
          onClick: () => router.push("/dashboard/subscription"),
          className: "!py-2",
        },
        ...(isEssentials ? [] : [{
          key: "store-management",
          icon: <Store className="w-4 h-4" />,
          label: <span className="text-sm font-medium">{t.admin.storeManagement}</span>,
          onClick: () => router.push("/dashboard/store-management"),
          className: "!py-2",
        }]),
      ]
    : [];

  const changePasswordItem: NonNullable<MenuProps["items"]>[number] = {
    key: "change-password",
    icon: <KeyRound className="w-4 h-4" />,
    label: <span className="text-sm font-medium">{t.admin.ownerPasswordTitle}</span>,
    onClick: () => router.push("/dashboard/change-password"),
    className: "!py-2",
  };

  const userMenu: MenuProps = {
    items: [
      {
        key: "user-info",
        label: (
          <div className="px-2 py-2 border-b border-border">
            <p className="text-sm font-semibold text-foreground">
              {user?.first_name} {user?.last_name}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {subtitle}
            </p>
          </div>
        ),
        disabled: true,
        className: "!cursor-default hover:!bg-transparent",
      },
      ...ownerItems,
      changePasswordItem,
      ...(storeSlug
        ? [
            {
              key: "view-shop",
              icon: <ExternalLink className="w-4 h-4" />,
              label: <span className="text-sm font-medium">{t.admin.menuViewStore}</span>,
              onClick: () => router.push(`/${storeSlug}`),
              className: "!py-2",
            },
            {
              key: "copy-store-link",
              icon: <Copy className="w-4 h-4" />,
              label: <span className="text-sm font-medium">{t.admin.menuCopyStoreLink}</span>,
              onClick: () => {
                navigator.clipboard
                  .writeText(`${window.location.origin}/${storeSlug}`)
                  .then(() => notify.success(t.admin.menuStoreLinkCopied))
                  .catch(() => notify.error(t.admin.menuStoreLinkCopyFailed));
              },
              className: "!py-2",
            },
          ]
        : []),
      {
        type: "divider",
      },
      {
        key: "logout",
        icon: <LogOut className="w-4 h-4" />,
        label: <span className="text-sm font-medium">{t.admin.logout}</span>,
        danger: true,
        onClick: handleLogout,
        className: "!py-2",
      },
    ],
  };

  return (
    <Dropdown
      menu={userMenu}
      trigger={["click"]}
      placement="bottomRight"
      classNames={{
        root: "modern-user-dropdown",
      }}
      styles={{
        root: {
          minWidth: "240px",
          boxShadow:
            "0 10px 25px rgba(0, 0, 0, 0.1), 0 4px 6px rgba(0, 0, 0, 0.05)",
          borderRadius: "12px",
        },
      }}
    >
      <button className="flex items-center gap-2.5 rounded-full border border-transparent p-0.5 hover:bg-muted transition-colors duration-200 active:scale-95 sm:border-border sm:py-1 sm:pl-1 sm:pr-3">
        {storeLoading ? (
          <div className="w-9 h-9 rounded-full bg-muted animate-pulse" />
        ) : store?.logo_url ? (
          <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 ring-1 ring-border">
            <Image
              src={store.logo_url}
              alt={store.store_name || "Store Logo"}
              width={36}
              height={36}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="flex items-center justify-center w-9 h-9 rounded-full bg-blue-500 text-white font-medium">
            {user?.first_name ? user.first_name.charAt(0).toUpperCase() : "U"}
          </div>
        )}
        <span className="hidden sm:flex flex-col items-start leading-tight text-left">
          <b className="max-w-[140px] truncate text-sm font-bold">
            {user?.first_name} {user?.last_name}
          </b>
          <small className="max-w-[140px] truncate text-xs text-muted-foreground">
            {access?.kind === "staff" ? access.roleName : t.admin.profileRoleOwner}
          </small>
        </span>
        {logoutLoading && <Spin size="small" />}
      </button>
    </Dropdown>
  );
}

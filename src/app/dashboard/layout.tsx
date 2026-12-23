"use client";

import React, { useState, useEffect, useRef } from "react";
// import Image from "next/image";
import Sidebar from "../components/admin/sidebar/Sidebar";
import MobileBottomNav from "../components/admin/sidebar/MobileBottomNav";
import SidebarProfile from "../components/admin/sidebar/SidebarProfile";
import { HeaderSearch } from "../components/admin/common/HeaderSearch";
import Breadcrumb from "@/app/components/admin/common/Breadcrumb";
import { Toaster } from "@/app/components/ui/sheiSonner/sonner";
import { Moon, PanelLeft, Sun, ArrowUp } from "lucide-react";
import {
  ConfigProvider,
  theme as antdTheme,
  App as AntdApp,
  Spin,
  Drawer,
} from "antd";
import { useSupabaseAuth } from "../../lib/hook/userCheckAuth";
import { useRouter, usePathname } from "next/navigation";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { USERTYPE } from "@/lib/types/enums"; // ← add this

import {
  getStoreBySlugWithLogo,
  StoreWithLogo,
} from "@/lib/queries/stores/getStoreBySlugWithLogo";
import { StoreStatusPopup } from "@/app/components/admin/common/StoreStatusPopup";
import TrialEnded from "@/app/components/admin/StoreStatus/TrialEnded";
import AccessRestricted from "@/app/components/admin/StoreStatus/AccessRestricted";
import SubscriptionLocked from "@/app/components/admin/StoreStatus/SubscriptionLocked";
import GracePeriodBanner from "@/app/components/admin/StoreStatus/GracePeriodBanner";
import SetupChecklistBanner from "@/app/components/admin/common/SetupChecklistBanner";
import { WhatsNewDialog } from "@/app/components/admin/common/WhatsNewDialog";
import { onStoreSetupCompleted, onStoreSetupProgress } from "@/lib/utils/storeSetupEvent";
import { getStoreSubscription, type StoreSubscription } from "@/lib/queries/subscription/getStoreSubscription";
import { getSubscriptionAccessState } from "@/lib/utils/subscriptionAccess";
import LanguageSwitcher from "@/app/components/common/LanguageSwitcher";
import { useTranslation } from "@/lib/hook/useTranslation";
import { PermissionsProvider } from "@/lib/context/PermissionsContext";
import { EssentialsPlanProvider } from "@/lib/context/EssentialsPlanContext";
import { EssentialsPlanGuard } from "@/app/components/admin/common/EssentialsPlanGuard";
import { isEssentialsPlan } from "@/lib/utils/essentialsPlan";
import { StaffAccessGuard } from "@/app/components/admin/staff/StaffAccessGuard";
import { BranchProvider } from "@/lib/context/BranchContext";
import { BranchSwitcher } from "@/app/components/admin/branches/BranchSwitcher";
import enUS from "antd/locale/en_US";

// Every date picker shows DD-MM-YYYY, matching the rest of the app.
const DASHBOARD_LOCALE = {
  ...enUS,
  DatePicker: {
    ...enUS.DatePicker!,
    lang: {
      ...enUS.DatePicker!.lang,
      fieldDateFormat: "DD-MM-YYYY",
      fieldDateTimeFormat: "DD-MM-YYYY HH:mm:ss",
      cellDateFormat: "D",
    },
  },
};

// import { supabase } from "@/lib/supabase";
// import { useSheiNotification } from "@/lib/hook/useSheiNotification";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const t = useTranslation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [mounted, setMounted] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const mainContentRef = useRef<HTMLDivElement>(null);

  const { session, loading: authLoading } = useSupabaseAuth();
  const router = useRouter();
  const pathname = usePathname();
  const {
    user,
    role,
    storeId,
    storeSlug,
    storeStatus,
    storeIsActive,
    loading: userLoading,
  } = useCurrentUser();

  const [store, setStore] = useState<StoreWithLogo | null>(null);
  const [storeLoading, setStoreLoading] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [subscription, setSubscription] = useState<StoreSubscription | null>(null);
  const [subLoading, setSubLoading] = useState(true);
  const dashboardReadyRef = useRef(false);
  // const [, setLogoutLoading] = useState(false);
  // const notify = useSheiNotification();

  // Set mounted to true after component mounts on client
  useEffect(() => {
    setMounted(true);
  }, []);

  // Redirect if no session
  useEffect(() => {
    if (!authLoading && !session) {
      router.replace("/admin-login");
    }
    // Store owners and their staff use the dashboard; what staff see inside
    // it is decided by StaffAccessGuard and the sidebar.
    // Only judge the role once it has finished loading, so a half-loaded or
    // failed lookup can never bounce a store owner to the home page.
    if (
      !userLoading &&
      role !== undefined &&
      role !== USERTYPE.STORE_OWNER &&
      role !== USERTYPE.STORE_STAFF
    ) {
      router.push("/");
    }
  }, [authLoading, session, router, role, userLoading]);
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

  // Setup can be finished/dismissed from a different route (the wizard at
  // /dashboard/complete-setup) than this layout, which stays mounted across
  // navigations — so react to the broadcast instead of only relying on the
  // fetch above ever re-running.
  useEffect(() => {
    return onStoreSetupCompleted(() => {
      setStore((prev) =>
        prev ? { ...prev, setup_completed_at: new Date().toISOString() } : prev,
      );
    });
  }, []);

  useEffect(() => {
    return onStoreSetupProgress((steps) => {
      setStore((prev) => (prev ? { ...prev, setup_progress: steps } : prev));
    });
  }, []);

  useEffect(() => {
    if (!storeId) {
      setSubLoading(false);
      return;
    }
    let cancelled = false;
    setSubLoading(true);
    getStoreSubscription(storeId)
      .then((sub) => {
        if (!cancelled) setSubscription(sub);
      })
      .finally(() => {
        if (!cancelled) setSubLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  // Mark mounted and resolve the real screen size in the same effect (rather
  // than a `mounted`-gated follow-up effect) so mobile devices only get one
  // extra render pass instead of two before the sidebar/drawer split is
  // correct — cuts down the visible desktop-sidebar flash on phone loads.
  useEffect(() => {
    setMounted(true);

    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      setIsSidebarOpen(!mobile); // Hidden on mobile by default, open on desktop
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Load saved theme - only run on client
  useEffect(() => {
    if (!mounted) return;

    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    if (savedTheme) {
      setTheme(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme === "dark");
    }
  }, [mounted]);

  // Handle scroll to show/hide back to top button
  useEffect(() => {
    if (!mounted) return;

    let scrollElement: HTMLElement | null = null;

    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement;
      const scrollTop =
        target.scrollTop ||
        window.scrollY ||
        document.documentElement.scrollTop;

      // Show button when scrolled down more than 200px
      if (scrollTop > 200) {
        setShowBackToTop(true);
      } else {
        setShowBackToTop(false);
      }
    };

    // Try to find the scrolling element
    const mainContent = mainContentRef.current;

    if (mainContent) {
      // Check if this element scrolls
      const hasScroll = mainContent.scrollHeight > mainContent.clientHeight;

      if (hasScroll) {
        scrollElement = mainContent;
      }
    }

    // If mainContent doesn't scroll, try parent elements
    if (!scrollElement && mainContent) {
      let parent = mainContent.parentElement;
      let level = 0;
      while (parent && level < 5) {
        const hasScroll = parent.scrollHeight > parent.clientHeight;
        if (hasScroll) {
          scrollElement = parent;
          break;
        }
        parent = parent.parentElement;
        level++;
      }
    }

    // Add event listener to the scrolling element
    if (scrollElement) {
      scrollElement.addEventListener("scroll", handleScroll, { passive: true });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      handleScroll({ target: scrollElement } as any);
    } else {
      // Fallback to window scroll
      window.addEventListener("scroll", handleScroll, { passive: true });
    }

    return () => {
      if (scrollElement) {
        scrollElement.removeEventListener("scroll", handleScroll);
      } else {
        window.removeEventListener("scroll", handleScroll);
      }
    };
  }, [mounted]);

  // Scroll to top function
  const scrollToTop = () => {
    // Try scrolling the ref element first
    if (mainContentRef.current) {
      const hasScroll =
        mainContentRef.current.scrollHeight >
        mainContentRef.current.clientHeight;
      if (hasScroll && mainContentRef.current.scrollTop > 0) {
        mainContentRef.current.scrollTo({
          top: 0,
          behavior: "smooth",
        });
        return;
      }
    }

    // Otherwise scroll the window
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Handle logout
  // const handleLogout = async () => {
  //   try {
  //     setLogoutLoading(true);
  //     await supabase.auth.signOut();
  //     notify.success("Logout successful!");
  //     router.push("/admin-login");
  //   } catch (err: unknown) {
  //     console.error("Logout error:", err);
  //     if (err instanceof Error) {
  //       notify.error(`Logout failed: ${err.message}`);
  //     } else {
  //       notify.error("Logout failed. Please try again.");
  //     }
  //   } finally {
  //     setLogoutLoading(false);
  //   }
  // };

  // User dropdown menu items
  // const userMenu: MenuProps = {
  //   items: [
  //     {
  //       key: "profile",
  //       icon: <User className="w-4 h-4" />,
  //       label: "Profile",
  //       disabled: true, // You can implement profile page later
  //     },
  //     {
  //       type: "divider",
  //     },
  //     {
  //       key: "logout",
  //       icon: <LogOut className="w-4 h-4" />,
  //       label: "Logout",
  //       danger: true,
  //       onClick: handleLogout,
  //     },
  //   ],
  // };

  // Combined loading states
  // The full-screen spinner is for the first load only. Once the dashboard has
  // rendered, a background refresh (token refresh, tab refocus, cache expiry)
  // must not swap the page for a spinner: that unmounts it, wiping an open
  // add/edit product form and dropping a navigation that was in flight.
  const stillLoading = authLoading || userLoading || storeLoading;
  if (!stillLoading) dashboardReadyRef.current = true;
  const isLoading = stillLoading && !dashboardReadyRef.current;

  // Check if user should be blocked from accessing dashboard
  const shouldBlockAccess = !isLoading && !storeIsActive;

  // Show loading state while all data is being fetched
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen flex-col gap-4">
        <Spin size="large" />
        <div className="text-primary">{t.admin.loading}</div>
      </div>
    );
  }

  // Show blocked access screen
  if (shouldBlockAccess) {
    if (storeStatus === "trial") {
      return <TrialEnded />;
    } else {
      return <AccessRestricted status={storeStatus ?? undefined} />;
    }
  }

  // Subscription-based lock (trial/paid period lapsed past its grace period).
  // The subscription page itself is always reachable so the owner can pay.
  const isSubscriptionRoute = pathname?.startsWith("/dashboard/subscription") ?? false;
  if (subLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen flex-col gap-4">
        <Spin size="large" />
        <div className="text-primary">{t.admin.loading}</div>
      </div>
    );
  }
  const accessState = getSubscriptionAccessState(subscription);
  if (!isSubscriptionRoute && accessState.state === "locked" && storeId) {
    return (
      <SubscriptionLocked
        storeId={storeId}
        state={accessState.state}
        daysLeftInGrace={accessState.daysLeftInGrace}
      />
    );
  }

  // Handle sidebar toggle
  const handleSidebarToggle = () => {
    if (isMobile) {
      setMobileDrawerOpen(true);
    } else {
      setIsSidebarOpen((prev) => !prev);
    }
  };

  const isStaff = role === USERTYPE.STORE_STAFF;

  // Show dashboard
  return (
    <PermissionsProvider userKey={user?.id ?? null}>
    <EssentialsPlanProvider value={isEssentialsPlan(subscription)} features={subscription?.plan?.features ?? undefined}>
    <BranchProvider userKey={user?.id ?? null}>
    <ConfigProvider
      locale={DASHBOARD_LOCALE}
      theme={{
        algorithm:
          theme === "dark"
            ? antdTheme.darkAlgorithm
            : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: "#3b82f6",
          borderRadius: 8,
        },
        components: {
          Menu: {
            itemColor: "var(--sidebar-foreground)",
            // --accent equals --sidebar-accent in dark mode but is a
            // distinct blue-tinted tone in light mode (where --sidebar-accent
            // is indistinguishable from the sidebar background itself) — one
            // token pair that works as a visible hover in both themes.
            itemHoverBg: "var(--accent)",
            itemHoverColor: "var(--accent-foreground)",
            itemSelectedBg: "var(--sidebar-primary)",
            itemSelectedColor: "var(--sidebar-primary-foreground)",
            groupTitleColor: "var(--sidebar-foreground)",
          },
          Drawer: {
            colorBgElevated: "var(--sidebar)",
          },
        },
      }}
    >
      <AntdApp
        message={{
          top: 24,
          duration: 2,
          maxCount: 3,
          rtl: false,
          prefixCls: "ant-message",
          getContainer: () => document.body,
        }}
      >
        <div className="h-screen flex flex-col overflow-x-hidden">
          {/* Header */}
          <header
            className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-1.5 py-1.5 shadow-md sticky top-0 z-50 shrink-0"
            style={{
              background: "var(--card)",
              color: "var(--card-foreground)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-none px-1">
              {/* Phones open the menu from the bottom tab bar, so the button is only for the desktop sidebar. */}
              {!isMobile && (
                <button
                  onClick={handleSidebarToggle}
                  aria-label={t.admin.menu}
                  className="p-2 rounded hover:opacity-70 transition-transform duration-300 shrink-0"
                  style={{ background: "var(--muted)" }}
                >
                  <PanelLeft
                    className={`w-5 h-5 transition-transform duration-300 ${
                      !isSidebarOpen ? "rotate-0" : "rotate-180"
                    }`}
                  />
                </button>
              )}

              <h1 className="text-lg font-extrabold tracking-tight leading-none truncate sm:max-w-[50vw]">
                {store?.store_name ? `${store.store_name} ` : t.admin.dashboardFallback}
              </h1>
            </div>

            <HeaderSearch />

            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <div className="hidden sm:block">
                <BranchSwitcher />
              </div>
              <LanguageSwitcher />
              {/* Theme toggle button */}
              <button
                onClick={() => {
                  const newTheme = theme === "light" ? "dark" : "light";
                  setTheme(newTheme);
                  localStorage.setItem("theme", newTheme);
                  document.documentElement.classList.toggle(
                    "dark",
                    newTheme === "dark",
                  );
                }}
                className="p-2 rounded-full hover:bg-muted transition shrink-0"
              >
                {theme === "light" ? (
                  <Moon className="w-5 h-5" />
                ) : (
                  <Sun className="w-5 h-5" />
                )}
              </button>

              {/* User profile + logout */}
              <SidebarProfile />
            </div>

            {/* Phones: the branch picker gets its own row (nothing shows when the store has no branches). */}
            <div className="order-last w-full sm:hidden empty:hidden">
              <BranchSwitcher />
            </div>
          </header>

          <div className="flex flex-1 min-h-0">
            {/* Antd's submenu-title "open" highlight (e.g. "Users" while
                "All Users" is selected) draws from the global colorPrimary
                token, not the Menu component tokens above — nesting a
                ConfigProvider here scopes the fix to the sidebar's own accent
                (matching --sidebar-primary) without touching colorPrimary for
                every other antd component in the dashboard. */}
            <ConfigProvider theme={{ token: { colorPrimary: "#00bc7d" } }}>
              {/* Desktop Sidebar - Hidden on mobile */}
              {!isMobile && (
                <div
                  className="sticky top-0 h-full shadow-md transition-all duration-300"
                  style={{ background: "var(--sidebar)" }}
                >
                  <Sidebar collapsed={!isSidebarOpen} themeMode={theme} />
                </div>
              )}

              {/* Mobile Drawer for Sidebar - Now takes 100% width */}
              <Drawer
                title={t.admin.menu}
                placement="bottom"
                open={mobileDrawerOpen}
                onClose={() => setMobileDrawerOpen(false)}
                size="100%"
                closable={true} // <-- ensures default X shows
                styles={{
                  body: { padding: 0 },
                  header: {
                    padding: "16px 20px",
                    borderBottom: "1px solid var(--border)",
                  },
                }}
              >
                <div className="h-full">
                  <Sidebar
                    collapsed={false}
                    themeMode={theme}
                    isMobile={true}
                    onMobileMenuClick={() => setMobileDrawerOpen(false)}
                  />
                </div>
              </Drawer>
            </ConfigProvider>

            {/* Main content */}
            <main
              className="flex-1 flex flex-col overflow-auto min-h-0 min-w-0 relative"
              style={{
                background: "var(--background)",
                color: "var(--foreground)",
              }}
            >
              <Toaster position="top-right" />

              {!isStaff && <WhatsNewDialog />}

              {accessState.state === "grace" && (
                <GracePeriodBanner daysLeftInGrace={accessState.daysLeftInGrace} />
              )}

              {!isStaff && store && storeId && !store.setup_completed_at && (
                <SetupChecklistBanner
                  storeId={storeId}
                  storeSlug={store.store_slug}
                  setupProgress={store.setup_progress ?? []}
                />
              )}

              <div className="flex justify-between items-center p-2 bg-card shadow-sm border-b border-border">
                <Breadcrumb />
                {/* On an active plan with no trial date the shop is past its trial, whatever stores.status still says. */}
                {store && storeStatus && !(storeStatus === "trial" && subscription?.status === "active" && !subscription.trial_ends_at) && (
                  <StoreStatusPopup
                    status={storeStatus}
                    isActive={storeIsActive}
                    createdAt={store.created_at}
                    trialEndsAt={subscription?.trial_ends_at}
                  />
                )}
              </div>

              <div
                // On phones the fixed tab bar covers the bottom ~64px, so leave room for it.
                className={`flex-1 p-3 bg-background ${isMobile ? "pb-24" : ""}`}
                ref={mainContentRef}
              >
                <StaffAccessGuard>
                  <EssentialsPlanGuard>{children}</EssentialsPlanGuard>
                </StaffAccessGuard>
              </div>
            </main>
          </div>

          {isMobile && <MobileBottomNav onOpenMenu={() => setMobileDrawerOpen(true)} />}

          {/* Back to Top Button - Only visible after scrolling down */}
          {showBackToTop && (
            <button
              onClick={scrollToTop}
              className={`fixed ${isMobile ? "bottom-20" : "bottom-4"} right-2 p-4 rounded-full shadow-2xl hover:shadow-xl transition-all duration-300 hover:scale-110`}
              style={{
                background: "#3b82f6",
                color: "#ffffff",
                zIndex: 9999,
              }}
              aria-label="Back to top"
            >
              <ArrowUp className="w-6 h-6" />
            </button>
          )}
        </div>
      </AntdApp>
    </ConfigProvider>
    </BranchProvider>
    </EssentialsPlanProvider>
    </PermissionsProvider>
  );
}

//layout

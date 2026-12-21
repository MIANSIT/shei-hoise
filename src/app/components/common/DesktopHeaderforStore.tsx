"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { usePathname } from "next/navigation";
import StoreLogoTitle from "../header/StoreLogoTitle";
import { NavLink } from "../header/NavMenu";
import AuthButtons from "../header/AuthButtons";
import ThemeToggle from "../theme/ThemeToggle";
import ShoppingCartIcon from "../cart/ShoppingCartIcon";
import CartSidebar from "../cart/CartSidebar";
import { HeaderSearch } from "./HeaderSearch";
import { useCurrentCustomer } from "@/lib/hook/useCurrentCustomer";
import UserDropdownDesktop from "./UserDropdownDesktop";
import {
  getStoreBySlugWithLogo,
  StoreWithLogo,
} from "@/lib/queries/stores/getStoreBySlugWithLogo";
import { SheiSkeleton } from "../ui/shei-skeleton";
import LanguageSwitcher from "./LanguageSwitcher";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useOpenCartRequests } from "@/lib/utils/cartDrawerEvent";

interface DesktopHeaderProps {
  storeSlug: string;
  isAdmin?: boolean;
  hasAnnouncement?: boolean;
}

export default function DesktopHeader({
  storeSlug,
  isAdmin = false,
  hasAnnouncement = false,
}: DesktopHeaderProps) {
  const [isCartOpen, setIsCartOpen] = useState(false);
  // The home page's cart bar asks for the drawer through this event.
  useOpenCartRequests(() => setIsCartOpen(true));
  const [isHydrated, setIsHydrated] = useState(false);
  const [store, setStore] = useState<StoreWithLogo | null>(null);
  const [isStoreLoading, setIsStoreLoading] = useState(true);

  const {
    customer,
    loading: customerLoading,
    isLoggedIn,
    authEmail,
  } = useCurrentCustomer(storeSlug);

  const pathname = usePathname();
  const t = useTranslation();

  useEffect(() => {
    setIsHydrated(true);

    async function fetchStore() {
      try {
        setIsStoreLoading(true);
        const storeData = await getStoreBySlugWithLogo(storeSlug);
        setStore(storeData);
      } catch (error) {
        console.error("Failed to fetch store:", error);
        setStore(null);
      } finally {
        setIsStoreLoading(false);
      }
    }

    fetchStore();
  }, [storeSlug]);

  const navLinks: NavLink[] = [
    { name: t.nav.home, path: `/${storeSlug}` },
    { name: t.nav.shop, path: `/${storeSlug}/shop` },
    { name: t.nav.generateOrder, path: `/${storeSlug}/generate-orders-link` },
  ];

  // AuthLinks for non-logged-in customers
  const authLinks: NavLink[] =
    !isAdmin && !isLoggedIn
      ? [
          {
            name: t.nav.login,
            path: `/${storeSlug}/login?redirect=/${storeSlug}`,
          },
          {
            name: t.nav.signup,
            path: `/${storeSlug}/signup?redirect=/${storeSlug}`,
            isHighlighted: true,
          },
        ]
      : [];

  // Get customer display info
  const customerDisplayName =
    customer?.name || authEmail?.split("@")[0] || "Customer";
  const customerDisplayEmail = customer?.email || authEmail || "";

  return (
    <>
      <header
        className={`store-desktop-header hidden md:flex fixed left-0 w-full h-16 items-center justify-between px-8 z-50 bg-transparent backdrop-blur-md text-header-foreground ${
          hasAnnouncement ? "top-9" : "top-0"
        }`}
      >
        <div className="flex items-center gap-8">
          {/* Store Logo & Title */}
          {isStoreLoading ? (
            <div className="flex items-center gap-3">
              <SheiSkeleton className="w-8 h-8 rounded" />
              <SheiSkeleton className="w-32 h-6 rounded" />
            </div>
          ) : (
            <StoreLogoTitle
              storeSlug={storeSlug}
              storeName={store?.store_name}
              logoUrl={store?.logo_url}
              showTitle={true}
            />
          )}

          {/* Navigation Links */}
          {isStoreLoading ? (
            <div className="flex gap-4">
              {[1, 2].map((item) => (
                <SheiSkeleton key={item} className="w-20 h-10 rounded-md" />
              ))}
            </div>
          ) : (
            <div className="flex gap-4">
              {navLinks.map((link) => {
                const isActive = isHydrated && pathname === link.path;
                if (!link.path) return null;
                return (
                  <HoverPrefetchLink
                    key={link.path}
                    href={link.path}
                    className={`px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200 ${
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-header-foreground hover:bg-header-foreground/10"
                    }`}
                  >
                    {link.name}
                  </HoverPrefetchLink>
                );
              })}

              {/* Show My Orders link for logged-in customers */}
              {isLoggedIn && (
                <Link
                  href={`/${storeSlug}/order-status`}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200 ${
                    pathname === `/${storeSlug}/order-status`
                      ? "bg-accent text-accent-foreground"
                      : "text-header-foreground hover:bg-header-foreground/10"
                  }`}
                >
                  {t.nav.myOrders}
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-5">
          {/* Show skeleton while loading */}
          {customerLoading ? (
            <div className="flex items-center gap-5">
              <SheiSkeleton className="w-6 h-6 rounded" />
              <SheiSkeleton className="w-6 h-6 rounded" />
              <div className="flex gap-2">
                <SheiSkeleton className="w-16 h-10 rounded-md" />
                <SheiSkeleton className="w-16 h-10 rounded-md" />
              </div>
            </div>
          ) : (
            <>
              <HeaderSearch storeSlug={storeSlug} />
              <LanguageSwitcher tone="header" />
              <ThemeToggle />
              <ShoppingCartIcon onClick={() => setIsCartOpen(true)} />

              {/* Show user dropdown or auth buttons */}
              {isLoggedIn ? (
                <UserDropdownDesktop
                  customerName={customerDisplayName}
                  customerEmail={customerDisplayEmail}
                  storeSlug={storeSlug}
                />
              ) : !isAdmin ? (
                <AuthButtons
                  links={authLinks}
                  isAdminPanel={false}
                  tone="header"
                />
              ) : null}
            </>
          )}
        </div>
      </header>

      {/* Spacer */}
      <div className="h-16 hidden lg:block" />
      <CartSidebar isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </>
  );
}

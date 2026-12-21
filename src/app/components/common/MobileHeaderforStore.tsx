"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { usePathname } from "next/navigation";
import { HiOutlineMenu, HiOutlineX } from "react-icons/hi";
import { NavLink } from "../header/NavMenu";
import ThemeToggle from "../theme/ThemeToggle";
import ShoppingCartIcon from "../cart/ShoppingCartIcon";
import CartSidebar from "../cart/CartSidebar";
import { HeaderSearch } from "./HeaderSearch";
import StoreLogoTitle from "../header/StoreLogoTitle";
import UserDropdownMobile from "./UserDropdownMobile";
import { useCurrentCustomer } from "@/lib/hook/useCurrentCustomer";
import {
  getStoreBySlugWithLogo,
  StoreWithLogo,
} from "@/lib/queries/stores/getStoreBySlugWithLogo";
import AuthButtons from "../header/AuthButtons";
import { SheiSkeleton } from "../ui/shei-skeleton";
import LanguageSwitcher from "./LanguageSwitcher";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useOpenCartRequests } from "@/lib/utils/cartDrawerEvent";

interface MobileHeaderProps {
  storeSlug: string;
  isAdmin?: boolean;
  hasAnnouncement?: boolean;
}

export default function MobileHeader({
  storeSlug,
  isAdmin = false,
  hasAnnouncement = false,
}: MobileHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  // The home page's cart bar asks for the drawer through this event.
  useOpenCartRequests(() => setIsCartOpen(true));
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [store, setStore] = useState<StoreWithLogo | null>(null);
  const [isStoreLoading, setIsStoreLoading] = useState(true);

  const {
    customer,
    loading: customerLoading,
    isLoggedIn,
    authEmail,
  } = useCurrentCustomer(storeSlug);

  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);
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

  // Click outside handler
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuOpen]);

  // Close menu when route changes
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const navLinks: NavLink[] = [
    { name: t.nav.home, path: `/${storeSlug}` },
    { name: t.nav.shop, path: `/${storeSlug}/shop` },
    { name: t.nav.generateOrder, path: `/${storeSlug}/generate-orders-link` },
  ];

  // AuthLinks for mobile menu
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

  // Get customer display name
  const customerDisplayName =
    customer?.name || authEmail?.split("@")[0] || t.user.customer;
  const customerDisplayEmail = customer?.email || authEmail || "";

  return (
    <>
      <header
        ref={menuRef}
        className={`bg-header text-header-foreground px-4 py-3 shadow-md lg:hidden fixed left-0 w-full z-50 ${
          hasAnnouncement ? "top-9" : "top-0"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          {/* Store Logo & Title — title stays visible (truncates) even while search is expanded */}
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
            />
          )}

          {/* Header Icons — collapse to just search while it's expanded, same tight-header reasoning */}
          {customerLoading ? (
            <div className="flex items-center gap-2">
              <SheiSkeleton className="w-6 h-6 rounded" />
              <SheiSkeleton className="w-6 h-6 rounded" />
              <SheiSkeleton className="w-6 h-6 rounded" />
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <HeaderSearch storeSlug={storeSlug} onExpandedChange={setSearchExpanded} />
              {!searchExpanded && (
                <>
                  <ThemeToggle />
                  <ShoppingCartIcon onClick={() => setIsCartOpen(true)} />
                  <button
                    className="text-header-foreground hover:bg-header-foreground/10 p-2 rounded-md"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-label={menuOpen ? "Close menu" : "Open menu"}
                  >
                    {menuOpen ? (
                      <HiOutlineX size={18} />
                    ) : (
                      <HiOutlineMenu size={18} />
                    )}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="relative">
          <nav
            className={`transition-all duration-300 ease-in-out bg-background text-foreground ${
              menuOpen
                ? "max-h-125 opacity-100 mt-2 overflow-visible"
                : "max-h-0 opacity-0 overflow-hidden"
            }`}
          >
            <ul
              className={`space-y-2 p-3 ${
                menuOpen ? "" : "pointer-events-none"
              }`}
            >
              {isStoreLoading ? (
                // Skeleton for nav
                <div className="space-y-2">
                  {[1, 2].map((item) => (
                    <SheiSkeleton
                      key={item}
                      className="w-full h-10 rounded-md"
                    />
                  ))}
                </div>
              ) : (
                <>
                  {navLinks.map((link) => {
                    const isActive = isHydrated && pathname === link.path;
                    if (!link.path) return null;

                    return (
                      <li key={link.path}>
                        <HoverPrefetchLink
                          href={link.path}
                          className={`block py-2 px-3 rounded-md transition-colors duration-200 text-left text-sm ${
                            isActive
                              ? "bg-accent text-accent-foreground"
                              : "text-foreground hover:bg-accent"
                          } ${!menuOpen ? "pointer-events-none" : ""}`}
                          onClick={() => setMenuOpen(false)}
                          tabIndex={menuOpen ? 0 : -1}
                        >
                          {link.name}
                        </HoverPrefetchLink>
                      </li>
                    );
                  })}

                  {/* My Orders link for logged-in customers */}
                  {isLoggedIn && (
                    <li>
                      <Link
                        href={`/${storeSlug}/order-status`}
                        className={`block py-2 px-3 rounded-md transition-colors duration-200 text-left text-sm ${
                          pathname === `/${storeSlug}/order-status`
                            ? "bg-accent text-accent-foreground"
                            : "text-foreground hover:bg-accent"
                        } ${!menuOpen ? "pointer-events-none" : ""}`}
                        onClick={() => setMenuOpen(false)}
                        tabIndex={menuOpen ? 0 : -1}
                      >
                        {t.nav.myOrders}
                      </Link>
                    </li>
                  )}

                  {/* Language — moved out of the top icon row (too tight alongside search/cart/theme/menu on mobile) into here, where there's room */}
                  <li className="flex items-center justify-between py-2 px-3">
                    <span className="text-sm text-muted-foreground">{t.nav.language}</span>
                    <LanguageSwitcher />
                  </li>

                  {/* User Section */}
                  {customerLoading ? (
                    <>
                      <li>
                        <div className="border-t border-border my-2" />
                      </li>
                      <li>
                        <SheiSkeleton className="w-full h-10 rounded-md" />
                      </li>
                    </>
                  ) : isLoggedIn ? (
                    <>
                      <li>
                        <div className="border-t border-border my-2" />
                      </li>
                      <li
                        className={`${!menuOpen ? "pointer-events-none" : ""}`}
                      >
                        <UserDropdownMobile
                          customerName={customerDisplayName}
                          customerEmail={customerDisplayEmail}
                          storeSlug={storeSlug}
                        />
                      </li>
                    </>
                  ) : !isAdmin ? (
                    <>
                      <li>
                        <div className="border-t border-border my-2" />
                      </li>
                      <li
                        className={`${!menuOpen ? "pointer-events-none" : ""}`}
                      >
                        <AuthButtons
                          links={authLinks}
                          isVertical={true}
                          isAdminPanel={false}
                          tone="header"
                        />
                      </li>
                    </>
                  ) : null}
                </>
              )}
            </ul>
          </nav>
        </div>
      </header>

      <div className="h-15 lg:hidden" />
      <CartSidebar isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </>
  );
}

import { storeBase, storeHome } from "@/lib/utils/storePath";
import { Lock, Home, LogIn, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/hook/useTranslation";

interface AccessDeniedProps {
  title?: string;
  message?: string;
  showLoginButton?: boolean;
  showHomeButton?: boolean;
  showSignupButton?: boolean;
}

export function AccessDenied({
  title,
  message,
  showLoginButton = true,
  showHomeButton = true,
  showSignupButton = false, // Add signup button option
}: AccessDeniedProps) {
  const t = useTranslation();
  const resolvedTitle = title ?? t.admin.accessDeniedTitle;
  const resolvedMessage = message ?? t.admin.accessDeniedDefaultMsg;
  const pathname = usePathname();
  const params = useParams<{ store_slug?: string }>();
  const [isHydrated, setIsHydrated] = useState(false);

  // Handle hydration to avoid hydration mismatches
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const isLoginActive = isHydrated && pathname.includes("/login");
  const isSignupActive = isHydrated && pathname.includes("/signup");

  // Extract store slug from pathname (first segment after /)
  const getStoreSlug = () => {
    if (!isHydrated) return null;

    // The route knows the store, also on its own domain where the address bar has no slug.
    if (params?.store_slug) return params.store_slug;

    // Remove leading slash and split by slashes
    const pathSegments = pathname.replace(/^\//, "").split("/");

    // If we have at least one segment (store slug), return it
    if (pathSegments.length > 0 && pathSegments[0]) {
      // Make sure it's not a reserved route
      const reservedRoutes = [
        "login", "signup", "sign-up", "register", "auth", 
        "admin", "dashboard", "api", "checkout", "order-status"
      ];
      
      if (!reservedRoutes.includes(pathSegments[0])) {
        return pathSegments[0];
      }
    }

    return null; // No store slug found
  };

  // Create URLs with store slug
  const storeSlug = getStoreSlug();
  const storeHomeUrl = storeSlug ? `${storeHome(storeSlug)}` : "/";
  
  // Store-specific auth URLs
  const loginUrl = storeSlug 
    ? `${storeBase(storeSlug)}/login?redirect=${encodeURIComponent(pathname)}`
    : `/login?redirect=${encodeURIComponent(pathname)}`;
  
  const signupUrl = storeSlug 
    ? `${storeBase(storeSlug)}/signup?redirect=${encodeURIComponent(pathname)}`
    : `/signup?redirect=${encodeURIComponent(pathname)}`;

  // Get button text based on current page
  const getLoginButtonText = () => {
    if (isLoginActive) return t.admin.accessDeniedCurrentlyOnLogin;
    if (storeSlug) return t.admin.accessDeniedLoginShort;
    return t.admin.accessDeniedLogin;
  };

  const getSignupButtonText = () => {
    if (isSignupActive) return t.admin.accessDeniedCurrentlyOnSignup;
    if (storeSlug) return `${t.admin.accessDeniedJoinPrefix} ${storeSlug}`;
    return t.admin.accessDeniedSignup;
  };

  const linkBase =
    "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90";

  // No full-screen wrapper or fixed greys: inside a store this sits between the store's own header
  // and footer and follows its colours; inside the dashboard it follows the dashboard theme.
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
        <div className="mb-4 flex justify-center">
          <div className="rounded-2xl bg-primary/10 p-3.5">
            <Lock className="h-7 w-7 text-primary" />
          </div>
        </div>
        <h1 className="text-xl font-semibold text-card-foreground">{resolvedTitle}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{resolvedMessage}</p>

        <div className="mt-6 flex flex-col gap-3">
          {showLoginButton && (
            <Link href={loginUrl} className={`${linkBase} bg-primary text-primary-foreground`}>
              <LogIn className="h-4 w-4" />
              {getLoginButtonText()}
            </Link>
          )}

          {showSignupButton && (
            <Link href={signupUrl} className={`${linkBase} bg-primary text-primary-foreground`}>
              <UserPlus className="h-4 w-4" />
              {getSignupButtonText()}
            </Link>
          )}

          {showHomeButton && (
            <Link
              href={storeHomeUrl}
              className={`${linkBase} border border-border bg-transparent text-card-foreground hover:bg-muted`}
            >
              <Home className="h-4 w-4" />
              {t.admin.accessDeniedGoBackToStore}
            </Link>
          )}
        </div>

        <p className="mt-5 text-xs text-muted-foreground">
          {t.admin.accessDeniedHelpText} {storeSlug && t.admin.accessDeniedStoreSpecific}
        </p>
      </div>
    </div>
  );
}

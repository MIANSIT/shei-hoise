"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useIsEssentialsPlan, usePlanFeatureFlags } from "@/lib/context/EssentialsPlanContext";
import { ESSENTIALS_HOME, isEssentialsRoute } from "@/lib/utils/essentialsPlan";
import { ProFeaturePreview } from "./ProFeaturePreview";

interface EssentialsPlanGuardProps {
  children: React.ReactNode;
}

/**
 * Wraps every dashboard page. On an essentials plan, signing in (or opening /dashboard) lands on
 * Orders, and any page outside Orders, Products and Customers shows the Pro offer over a blurred
 * page, including Home when it is picked from the menu. Other plans pass through.
 */
export function EssentialsPlanGuard({ children }: EssentialsPlanGuardProps) {
  const isEssentials = useIsEssentialsPlan();
  const features = usePlanFeatureFlags();
  const pathname = usePathname() ?? "/dashboard";
  const router = useRouter();
  const isOverview = pathname.replace(/\/+$/, "") === "/dashboard";
  // True only until the first page after loading, so a later click on Home shows its offer instead of bouncing to Orders.
  const [isLanding, setIsLanding] = useState(isOverview);
  if (isLanding && !isOverview) setIsLanding(false);
  // A plan that switches the Dashboard page on lands there; otherwise on Orders.
  const redirecting = isEssentials && isOverview && isLanding && !isEssentialsRoute("/dashboard", features);

  useEffect(() => {
    if (redirecting) router.replace(ESSENTIALS_HOME);
  }, [redirecting, router]);

  if (!isEssentials) return <>{children}</>;
  if (redirecting) return null;
  return isEssentialsRoute(pathname, features) ? <>{children}</> : <ProFeaturePreview pathname={pathname} />;
}

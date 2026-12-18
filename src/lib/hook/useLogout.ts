"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { clearUserCache } from "@/lib/hook/useCurrentUser";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useTranslation } from "@/lib/hook/useTranslation";

/**
 * Signs the admin user out and returns to the admin login page.
 * @returns `logout` to call, and `loading` while it runs
 */
export function useLogout() {
  const router = useRouter();
  const notify = useSheiNotification();
  const t = useTranslation();
  const [loading, setLoading] = useState(false);

  const logout = async () => {
    try {
      setLoading(true);
      await supabase.auth.signOut();
      clearUserCache();
      notify.success(t.admin.logoutSuccess);
      router.push("/admin-login");
    } catch (err: unknown) {
      console.error("Logout error:", err);
      if (err instanceof Error) {
        notify.error(`${t.admin.logoutFailed}${err.message}`);
      } else {
        notify.error(t.admin.logoutRetry);
      }
    } finally {
      setLoading(false);
    }
  };

  return { logout, loading };
}

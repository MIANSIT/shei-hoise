"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getPayPage } from "@/lib/queries/onlinePayment/customer";
import { forgetPayment, pendingPayment } from "@/lib/utils/pendingPayment";
import { useTranslation } from "@/lib/hook/useTranslation";

/** A bar leading back to an unpaid online order placed on this device. */
export function PayReminder({ storeSlug }: { storeSlug: string }) {
  const t = useTranslation();
  const pathname = usePathname();
  const [href, setHref] = useState<string | null>(null);
  const onPayPage = pathname.includes("/pay/");

  useEffect(() => {
    const token = pendingPayment(storeSlug);
    if (onPayPage) {
      // Leaving the pay page must not flash the old bar before the fresh status arrives.
      setHref(null);
      return;
    }
    if (!token) return;
    let cancelled = false;
    getPayPage(token)
      .then((page) => {
        if (cancelled) return;
        if (page && (page.status === "waiting" || page.status === "not_found")) {
          setHref(`/${storeSlug}/pay/${token}`);
        } else {
          forgetPayment(storeSlug);
          setHref(null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeSlug, onPayPage, pathname]);

  if (!href || onPayPage) return null;

  return (
    <div className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-lg flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-amber-900">{t.onlinePay.reminder}</span>
      <Link href={href} className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
        {t.onlinePay.reminderPay}
      </Link>
    </div>
  );
}

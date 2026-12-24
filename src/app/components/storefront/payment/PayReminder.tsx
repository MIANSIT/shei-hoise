"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getOpenPayments, type OpenPayment } from "@/lib/queries/onlinePayment/customer";
import { forgetPayment, pendingPayments } from "@/lib/utils/pendingPayment";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

/** A bar leading back to the unpaid online orders placed on this device: one order, or a short list when there are several. */
export function PayReminder({ storeSlug }: { storeSlug: string }) {
  const t = useTranslation();
  const n = useLocalNum();
  const pathname = usePathname();
  const [items, setItems] = useState<OpenPayment[]>([]);
  const [expanded, setExpanded] = useState(false);
  const onPayPage = pathname.includes("/pay/");

  useEffect(() => {
    if (onPayPage) {
      // Leaving the pay page must not flash the old bar before the fresh status arrives.
      setItems([]);
      return;
    }
    const tokens = pendingPayments(storeSlug);
    if (tokens.length === 0) return;
    let cancelled = false;
    getOpenPayments(tokens)
      .then(({ open, done }) => {
        if (cancelled) return;
        done.forEach((token) => forgetPayment(storeSlug, token));
        setItems(open);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeSlug, onPayPage, pathname]);

  if (items.length === 0 || onPayPage) return null;

  const payHref = (item: OpenPayment) => `${storeBase(storeSlug)}/pay/${item.token}`;
  const barClass = "fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-xl border border-amber-300 bg-amber-50 shadow-lg";
  const payButton = "shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground";

  if (items.length === 1) {
    return (
      <div className={`${barClass} flex items-center justify-between gap-3 px-4 py-3`}>
        <span className="text-sm font-medium text-amber-900">
          {t.onlinePay.reminder} <span className="whitespace-nowrap">· ৳{n(items[0].amount)}</span>
        </span>
        <Link href={payHref(items[0])} className={payButton}>
          {t.onlinePay.reminderPay}
        </Link>
      </div>
    );
  }

  return (
    <div className={barClass}>
      {expanded && (
        <ul className="max-h-60 divide-y divide-amber-200 overflow-y-auto border-b border-amber-200">
          {items.map((item) => (
            <li key={item.token} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="text-sm font-medium text-amber-900">
                #{item.orderNumber} · ৳{n(item.amount)}
              </span>
              <Link href={payHref(item)} className={payButton}>
                {t.onlinePay.reminderPay}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-sm font-medium text-amber-900">{t.onlinePay.reminderMany.replace("{n}", n(items.length))}</span>
        <button type="button" onClick={() => setExpanded((open) => !open)} aria-expanded={expanded} className={payButton}>
          {expanded ? t.onlinePay.reminderHide : t.onlinePay.reminderView}
        </button>
      </div>
    </div>
  );
}

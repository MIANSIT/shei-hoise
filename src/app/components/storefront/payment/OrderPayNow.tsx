"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { findPaymentToken, getTrackingPayments, type UnpaidOrder } from "@/lib/queries/onlinePayment/tracking";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";

/** Unpaid online orders on the tracking page: listed for a signed-in shopper, looked up by a guest. */
export function OrderPayNow({ storeSlug }: { storeSlug: string }) {
  const t = useTranslation();
  const n = useLocalNum();
  const router = useRouter();
  const [info, setInfo] = useState<{ show: boolean; orders: UnpaidOrder[] } | null>(null);
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getTrackingPayments(storeSlug)
      .then((result) => !cancelled && setInfo(result))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  if (!info || (!info.show && info.orders.length === 0)) return null;

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMissing(false);
    const token = await findPaymentToken(storeSlug, orderNumber, phone).catch(() => null);
    if (token) {
      router.push(`${storeBase(storeSlug)}/pay/${token}`);
      return;
    }
    setMissing(true);
    setBusy(false);
  };

  return (
    <div className="mx-auto w-full max-w-md space-y-2 px-4 pt-6">
      {info.orders.map((order) => (
        <div key={order.token} className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
          <span className="text-sm font-medium text-amber-900">
            #{order.orderNumber} · ৳{n(order.amount)}
          </span>
          <Link href={`${storeBase(storeSlug)}/pay/${order.token}`} className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground">
            {t.onlinePay.reminderPay}
          </Link>
        </div>
      ))}

      {info.orders.length === 0 && (
        <details className="rounded-xl border border-border bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold">{t.onlinePay.trackTitle}</summary>
          <form onSubmit={find} className="mt-3 space-y-2">
            <p className="text-xs text-muted-foreground">{t.onlinePay.trackDesc}</p>
            <input className={field} required aria-label={t.onlinePay.orderNumberLabel} placeholder={t.onlinePay.orderNumberLabel} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
            <input className={field} required inputMode="tel" aria-label={t.onlinePay.phoneLabel} placeholder={t.onlinePay.phoneLabel} value={phone} onChange={(e) => setPhone(e.target.value)} />
            {missing && <p role="alert" className="text-xs text-red-600">{t.onlinePay.orderNotFound}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-primary py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">
              {t.onlinePay.findOrder}
            </button>
          </form>
        </details>
      )}
    </div>
  );
}

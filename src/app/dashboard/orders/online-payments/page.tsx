"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getOpenOnlinePayments, getPaymentScreenshotUrl, reviewOnlinePayment } from "@/lib/queries/onlinePayment/owner";
import { getAuthenticatedStoreSlug } from "@/lib/queries/onlinePayment/storeSlug";
import type { OnlinePaymentRow, ReviewAction } from "@/lib/queries/onlinePayment/types";
import { useTranslation } from "@/lib/hook/useTranslation";
import FeatureGatedPage from "@/app/components/admin/common/FeatureGatedPage";

/** wa.me wants the number with the country code and nothing else. */
const waNumber = (phone: string) => phone.replace(/\D/g, "").replace(/^0/, "880");

export default function OnlinePaymentsRoute() {
  return (
    <FeatureGatedPage featureKey="online_payment">
      <OnlinePaymentsPage />
    </FeatureGatedPage>
  );
}

function OnlinePaymentsPage() {
  const t = useTranslation();
  const [rows, setRows] = useState<OnlinePaymentRow[] | null>(null);
  const [slug, setSlug] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await getOpenOnlinePayments();
    if (res.ok) setRows(res.data ?? []);
    else setLoadError(res.error);
  }, []);

  useEffect(() => {
    load();
    getAuthenticatedStoreSlug().then(setSlug);
  }, [load]);

  const review = async (row: OnlinePaymentRow, action: ReviewAction) => {
    if (action === "cancel" && !window.confirm(`#${row.orderNumber}: ${t.onlinePay.cancelConfirm}`)) return;
    setBusyId(row.orderId);
    const res = await reviewOnlinePayment(row.orderId, action);
    if (!res.ok) toast.error(res.error);
    await load();
    setBusyId(null);
  };

  const showScreenshot = async (orderId: string) => {
    const res = await getPaymentScreenshotUrl(orderId);
    if (!res.ok) toast.error(res.error);
    else if (res.data) window.open(res.data, "_blank", "noopener");
  };

  const whatsAppLink = (row: OnlinePaymentRow) => {
    const link = `${window.location.origin}/${slug}/pay/${row.token}`;
    return `https://wa.me/${waNumber(row.customerPhone)}?text=${encodeURIComponent(`${t.onlinePay.linkMessage} ${link}`)}`;
  };

  if (loadError) return <p className="p-6 text-sm text-red-600">{loadError}</p>;
  if (!rows) {
    return (
      <div className="p-6">
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  const section = (title: string, desc: string, list: OnlinePaymentRow[], verify: boolean) => (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">
        {title} <span className="text-muted-foreground">({list.length})</span>
      </h2>
      <p className="text-sm text-muted-foreground">{desc}</p>
      {list.length === 0 && <p className="text-sm text-muted-foreground">{t.onlinePay.empty}</p>}
      {list.map((row) => (
        <div key={row.orderId} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 text-sm">
            <p className="font-bold">
              #{row.orderNumber} · ৳{row.amount} · {row.method === "bkash" ? "bKash" : "Bangla QR"}
            </p>
            <p className="text-muted-foreground">
              {row.customerName} ·{" "}
              <a href={`tel:${row.customerPhone}`} className="underline">
                {row.customerPhone}
              </a>{" "}
              · {new Date(row.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
            </p>
            {verify && <p className="font-mono text-base">{row.trxId}</p>}
            {row.status === "not_found" && <p className="text-red-600">{t.onlinePay.trxNotFound}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {row.hasScreenshot && (
              <Button variant="outline" size="sm" onClick={() => showScreenshot(row.orderId)}>
                {t.onlinePay.screenshot}
              </Button>
            )}
            <Button size="sm" disabled={busyId === row.orderId} onClick={() => review(row, "received")}>
              {t.onlinePay.received}
            </Button>
            {verify ? (
              <Button variant="outline" size="sm" disabled={busyId === row.orderId} onClick={() => review(row, "not_found")}>
                {t.onlinePay.markNotFound}
              </Button>
            ) : (
              <>
                <Button variant="outline" size="sm" disabled={busyId === row.orderId} onClick={() => review(row, "cod")}>
                  {t.onlinePay.makeCod}
                </Button>
                <Button variant="outline" size="sm" disabled={busyId === row.orderId} onClick={() => review(row, "cancel")}>
                  {t.onlinePay.cancelOrder}
                </Button>
                {slug && row.customerPhone && (
                  <a
                    href={whatsAppLink(row)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-md border border-border px-3 text-sm font-medium"
                  >
                    {t.onlinePay.sendLink}
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      ))}
    </section>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-4 md:p-6">
      {section(t.onlinePay.toVerify, t.onlinePay.toVerifyDesc, rows.filter((r) => r.status === "submitted"), true)}
      {section(t.onlinePay.waiting, t.onlinePay.waitingDesc, rows.filter((r) => r.status !== "submitted"), false)}
    </div>
  );
}

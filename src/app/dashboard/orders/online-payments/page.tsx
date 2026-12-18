"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, MessageCircle, QrCode, Search, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  getOnlinePaymentPage,
  getOnlinePaymentSummary,
  getPaymentScreenshotUrl,
  reviewOnlinePayment,
  type HistoryFilter,
  type PaymentSummary,
} from "@/lib/queries/onlinePayment/owner";
import { getAuthenticatedStoreSlug } from "@/lib/queries/onlinePayment/storeSlug";
import type { OnlinePaymentRow, OnlinePayStatus, ReviewAction } from "@/lib/queries/onlinePayment/types";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import ConfirmModal from "@/app/components/admin/common/ConfirmModal";
import FeatureGatedPage from "@/app/components/admin/common/FeatureGatedPage";

/** wa.me wants the number with the country code and nothing else. */
const waNumber = (phone: string) => phone.replace(/\D/g, "").replace(/^0/, "880");

const PAGE_SIZE = 20;

const STATUS_STYLE: Record<OnlinePayStatus, string> = {
  waiting: "bg-amber-100 text-amber-800",
  submitted: "bg-orange-100 text-orange-800",
  not_found: "bg-red-100 text-red-700",
  received: "bg-emerald-100 text-emerald-800",
  switched_cod: "bg-slate-100 text-slate-700",
  cancelled: "bg-red-50 text-red-600",
};

type Tab = "verify" | "waiting" | "history";

export default function OnlinePaymentsRoute() {
  return (
    <FeatureGatedPage featureKey="online_payment">
      <OnlinePaymentsPage />
    </FeatureGatedPage>
  );
}

function MethodChip({ method }: { method: OnlinePaymentRow["method"] }) {
  return method === "bkash" ? (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-100 text-sm font-black text-pink-700">bK</span>
  ) : (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
      <QrCode className="h-5 w-5" />
    </span>
  );
}

/** A small hint from the screenshot: amber when its amount differs from what the payment needs, green when it matches. */
function AmountNote({ row }: { row: OnlinePaymentRow }) {
  const t = useTranslation();
  const n = useLocalNum();
  if (row.screenshotAmount == null) return null;
  if (Math.abs(row.screenshotAmount - row.amount) < 0.5) {
    return <p className="text-xs font-medium text-emerald-700">✓ {t.onlinePay.amountMatchOk}</p>;
  }
  return (
    <p role="alert" className="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">
      ⚠ {t.onlinePay.amountWarnOwner.replace("{found}", n(row.screenshotAmount)).replace("{need}", n(row.amount))}
    </p>
  );
}

function OnlinePaymentsPage() {
  const t = useTranslation();
  const n = useLocalNum();
  const [tab, setTab] = useState<Tab | null>(null);
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [list, setList] = useState<OnlinePaymentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [slug, setSlug] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cancelRow, setCancelRow] = useState<OnlinePaymentRow | null>(null);
  const [proof, setProof] = useState<{ row: OnlinePaymentRow; url: string | null } | null>(null);

  // Open on what needs the shop first: payments to check, otherwise the unpaid ones.
  const activeTab: Tab = tab ?? (summary && summary.verify.count === 0 && summary.waiting.count > 0 ? "waiting" : "verify");

  const loadSummary = useCallback(async () => {
    const res = await getOnlinePaymentSummary();
    if (res.ok && res.data) setSummary(res.data);
    else if (!res.ok) setLoadError(res.error);
  }, []);

  // The list is read from the database a page at a time, so it works however many payments there are.
  const loadList = useCallback(async () => {
    setListLoading(true);
    const res = await getOnlinePaymentPage({ bucket: activeTab, filter, search, offset: 0, limit: PAGE_SIZE });
    if (res.ok && res.data) {
      setList(res.data.rows);
      setTotal(res.data.total);
    } else if (!res.ok) {
      toast.error(res.error);
    }
    setListLoading(false);
  }, [activeTab, filter, search]);

  const loadMore = async () => {
    setListLoading(true);
    const res = await getOnlinePaymentPage({ bucket: activeTab, filter, search, offset: list.length, limit: PAGE_SIZE });
    if (res.ok && res.data) {
      const more = res.data.rows;
      setList((current) => [...current, ...more.filter((r) => !current.some((c) => c.orderId === r.orderId))]);
      setTotal(res.data.total);
    } else if (!res.ok) {
      toast.error(res.error);
    }
    setListLoading(false);
  };

  const load = useCallback(async () => {
    await Promise.all([loadSummary(), loadList()]);
  }, [loadSummary, loadList]);

  useEffect(() => {
    loadSummary();
    getAuthenticatedStoreSlug().then(setSlug);
  }, [loadSummary]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Searching waits for a short pause in typing, so every key press is not a database request.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const choose = (next: Tab) => setTab(next);

  const review = async (row: OnlinePaymentRow, action: ReviewAction) => {
    setBusyId(row.orderId);
    const res = await reviewOnlinePayment(row.orderId, action);
    if (!res.ok) toast.error(res.error);
    await load();
    setBusyId(null);
  };

  // The picture opens in a window over the page, with the TrxID and amount beside it to compare.
  const showScreenshot = async (target: OnlinePaymentRow) => {
    setProof({ row: target, url: null });
    const res = await getPaymentScreenshotUrl(target.orderId);
    if (!res.ok || !res.data) {
      toast.error(res.ok ? "No screenshot." : res.error);
      setProof(null);
      return;
    }
    setProof({ row: target, url: res.data });
  };

  const copyTrx = async (row: OnlinePaymentRow) => {
    if (!row.trxId) return;
    try {
      await navigator.clipboard.writeText(row.trxId);
      setCopiedId(row.orderId);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error(t.onlinePay.copy);
    }
  };

  // The customer's private pay link, to paste into any app (Messenger, SMS, WhatsApp Business and so on).
  const copyPayLink = async (target: OnlinePaymentRow) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${slug}/pay/${target.token}`);
      toast.success(t.onlinePay.linkCopied);
    } catch {
      toast.error(t.onlinePay.copy);
    }
  };

  const whatsAppLink = (row: OnlinePaymentRow) => {
    const link = `${window.location.origin}/${slug}/pay/${row.token}`;
    const message = t.onlinePay.linkMessage
      .replace("{name}", row.customerName.trim().split(/\s+/)[0] || "")
      .replace("{order}", row.orderNumber)
      .replace("{amount}", n(row.amount));
    return `https://wa.me/${waNumber(row.customerPhone)}?text=${encodeURIComponent(`${message} ${link}`)}`;
  };

  const statusLabel = (status: OnlinePayStatus) =>
    ({
      waiting: t.onlinePay.stWaiting,
      submitted: t.onlinePay.stSubmitted,
      not_found: t.onlinePay.stNotFound,
      received: t.onlinePay.stReceived,
      switched_cod: t.onlinePay.stSwitched,
      cancelled: t.onlinePay.stCancelled,
    })[status];

  if (loadError) return <p className="p-6 text-sm text-red-600">{loadError}</p>;
  if (!summary) {
    return (
      <div className="space-y-3 p-6">
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  const tiles: { id: Tab; label: string; count: number; amount: number; tone: string }[] = [
    { id: "verify", label: t.onlinePay.tabVerify, count: summary.verify.count, amount: summary.verify.amount, tone: "text-orange-600" },
    { id: "waiting", label: t.onlinePay.tabWaiting, count: summary.waiting.count, amount: summary.waiting.amount, tone: "text-amber-600" },
    { id: "history", label: t.onlinePay.statReceived, count: summary.received.count, amount: summary.received.amount, tone: "text-emerald-600" },
  ];

  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const actions = (row: OnlinePaymentRow) => {
    const busy = busyId === row.orderId;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" disabled={busy} onClick={() => review(row, "received")}>
          {t.onlinePay.received}
        </Button>
        {row.status === "submitted" ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => review(row, "not_found")}>
            {t.onlinePay.markNotFound}
          </Button>
        ) : (
          <>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => review(row, "cod")}>
              {t.onlinePay.makeCod}
            </Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setCancelRow(row)}>
              {t.onlinePay.cancelOrder}
            </Button>
            {slug && (
              <Button variant="ghost" size="sm" onClick={() => copyPayLink(row)}>
                <Copy className="mr-1 h-4 w-4" />
                {t.onlinePay.copyLink}
              </Button>
            )}
            {slug && row.customerPhone && (
              <a
                href={whatsAppLink(row)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t.onlinePay.sendLink}
                title={t.onlinePay.sendLink}
                className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-50 px-2.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
              >
                <MessageCircle className="h-4 w-4" />
                {t.onlinePay.whatsapp}
              </a>
            )}
          </>
        )}
        {row.hasScreenshot && (
          <Button variant="ghost" size="sm" onClick={() => showScreenshot(row)}>
            {t.onlinePay.screenshot}
          </Button>
        )}
      </div>
    );
  };

  const row = (r: OnlinePaymentRow) => (
    <div key={r.orderId} className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <MethodChip method={r.method} />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">
            #{r.orderNumber}
            {activeTab === "history" && (
              <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status]}`}>{statusLabel(r.status)}</span>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {r.customerName}
            {r.customerPhone && (
              <>
                {" · "}
                <a href={`tel:${r.customerPhone}`} className="underline">
                  {r.customerPhone}
                </a>
              </>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {r.part === "delivery" ? t.onlinePay.partDelivery : r.part === "advance" ? t.onlinePay.partAdvance : t.onlinePay.partFull} · {when(r.reviewedAt ?? r.createdAt)}
          </p>
          <AmountNote row={r} />
        </div>
      </div>

      {r.trxId && (
        <button
          type="button"
          onClick={() => copyTrx(r)}
          title={t.onlinePay.copy}
          className="flex items-center gap-2 self-start rounded-lg bg-muted px-2.5 py-1.5 font-mono text-sm font-semibold md:self-center"
        >
          {r.trxId}
          {copiedId === r.orderId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-muted-foreground" />}
        </button>
      )}

      <p className="text-lg font-bold md:w-24 md:text-right">৳{n(r.amount)}</p>

      {activeTab !== "history" ? (
        <div className="md:w-[22rem] md:justify-end">{actions(r)}</div>
      ) : (
        <div className="md:w-24 md:text-right">
          {r.hasScreenshot && (
            <Button variant="ghost" size="sm" onClick={() => showScreenshot(r)}>
              {t.onlinePay.screenshot}
            </Button>
          )}
        </div>
      )}
    </div>
  );

  const filters: { id: HistoryFilter; label: string }[] = [
    { id: "all", label: t.onlinePay.filterAll },
    { id: "received", label: t.onlinePay.stReceived },
    { id: "switched_cod", label: t.onlinePay.stSwitched },
    { id: "cancelled", label: t.onlinePay.stCancelled },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <ConfirmModal
        isOpen={cancelRow !== null}
        onClose={() => setCancelRow(null)}
        onConfirm={async () => {
          const target = cancelRow;
          setCancelRow(null);
          if (target) await review(target, "cancel");
        }}
        title={t.onlinePay.cancelConfirm}
        message={cancelRow ? t.onlinePay.cancelMessage.replace("{order}", cancelRow.orderNumber).replace("{amount}", n(cancelRow.amount)) : ""}
        confirmText={t.onlinePay.cancelYes}
        cancelText={t.onlinePay.cancelKeep}
        type="danger"
      />

      <Dialog open={proof !== null} onOpenChange={(open) => !open && setProof(null)}>
        <DialogContent className="sm:max-w-lg">
          {proof && (
            <>
              <DialogHeader>
                <DialogTitle>{t.onlinePay.proofTitle}</DialogTitle>
                <DialogDescription>
                  #{proof.row.orderNumber} · {proof.row.customerName} · ৳{n(proof.row.amount)}
                </DialogDescription>
              </DialogHeader>

              <div className="flex max-h-[60vh] min-h-40 items-center justify-center overflow-auto rounded-xl bg-muted">
                {proof.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={proof.url} alt={t.onlinePay.proofTitle} className="max-h-[60vh] w-auto object-contain" />
                ) : (
                  <p className="text-sm text-muted-foreground">{t.onlinePay.proofLoading}</p>
                )}
              </div>

              <AmountNote row={proof.row} />
              {proof.row.trxId && (
                <div className="flex items-center justify-between rounded-xl bg-muted px-3 py-2">
                  <span className="font-mono text-base font-semibold tracking-wide">{proof.row.trxId}</span>
                  <button
                    type="button"
                    onClick={() => copyTrx(proof.row)}
                    className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    {copiedId === proof.row.orderId ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedId === proof.row.orderId ? t.onlinePay.copied : t.onlinePay.copy}
                  </button>
                </div>
              )}

              <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-between">
                {proof.url ? (
                  <a href={proof.url} target="_blank" rel="noopener noreferrer" className="self-center text-sm font-medium text-primary underline">
                    {t.onlinePay.proofOpenFull}
                  </a>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  {proof.row.status === "submitted" && (
                    <>
                      <Button
                        variant="outline"
                        onClick={async () => {
                          const target = proof.row;
                          setProof(null);
                          await review(target, "not_found");
                        }}
                      >
                        {t.onlinePay.markNotFound}
                      </Button>
                      <Button
                        onClick={async () => {
                          const target = proof.row;
                          setProof(null);
                          await review(target, "received");
                        }}
                      >
                        {t.onlinePay.received}
                      </Button>
                    </>
                  )}
                  {proof.row.status !== "submitted" && (
                    <Button variant="outline" onClick={() => setProof(null)}>
                      {t.onlinePay.proofClose}
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Wallet className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold">{t.onlinePay.pageTitle}</h1>
          <p className="text-sm text-muted-foreground">{t.onlinePay.pageSubtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3" role="tablist">
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tile.id}
            onClick={() => choose(tile.id)}
            className={`rounded-2xl border p-3 text-left transition-all md:p-4 ${
              activeTab === tile.id ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border bg-card hover:border-foreground/30"
            }`}
          >
            <p className="text-xs font-medium text-muted-foreground md:text-sm">{tile.label}</p>
            <p className={`text-2xl font-bold md:text-3xl ${tile.tone}`}>{n(tile.count)}</p>
            <p className="text-xs text-muted-foreground">৳{n(tile.amount)}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.onlinePay.historySearch}
            aria-label={t.onlinePay.historySearch}
            className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm"
          />
        </div>
        {activeTab === "history" && (
          <div className="flex flex-wrap gap-1.5">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  filter === f.id ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="text-sm text-muted-foreground">
        {activeTab === "verify" ? t.onlinePay.toVerifyDesc : activeTab === "waiting" ? t.onlinePay.waitingDesc : t.onlinePay.historyDesc}
      </p>

      {listLoading && list.length === 0 ? (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      ) : list.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {search ? t.onlinePay.noMatch : activeTab === "history" ? t.onlinePay.historyEmpty : t.onlinePay.empty}
        </p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm">{list.map(row)}</div>
      )}

      {total > list.length && (
        <div className="flex justify-center">
          <Button variant="outline" disabled={listLoading} onClick={loadMore}>
            {t.onlinePay.showMore.replace("{n}", n(total - list.length))}
          </Button>
        </div>
      )}
    </div>
  );
}

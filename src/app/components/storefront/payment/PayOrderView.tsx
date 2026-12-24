"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getPayPage, submitPaymentProof, switchToCashOnDelivery, type PayResult } from "@/lib/queries/onlinePayment/customer";
import type { OnlineMethod, PayPageData } from "@/lib/queries/onlinePayment/types";
import { forgetPayment, rememberPayment } from "@/lib/utils/pendingPayment";
import { mismatchedAmount, readScreenshot } from "@/lib/utils/readTrxId";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

interface PayOrderViewProps {
  storeSlug: string;
  token: string;
  initial: PayPageData;
}

const card = "rounded-2xl border border-border bg-card p-4";
const primaryButton = "block w-full rounded-xl bg-primary px-4 py-3 text-center text-sm font-bold text-primary-foreground disabled:opacity-60";
const plainButton = "block w-full rounded-xl border border-border bg-card px-4 py-3 text-center text-sm font-semibold";

export function PayOrderView({ storeSlug, token, initial }: PayOrderViewProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [data, setData] = useState(initial);
  const [method, setMethod] = useState<OnlineMethod>(initial.method);
  const [trxId, setTrxId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState<"idle" | "busy" | "ok" | "fail">("idle");
  // The amount read from the screenshot, kept as a hint for the shop (and a gentle check for the shopper).
  const [shotAmount, setShotAmount] = useState<number | null>(null);
  const [wrongAmount, setWrongAmount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const open = data.status === "waiting" || data.status === "not_found";

  useEffect(() => {
    if (open) rememberPayment(storeSlug, token);
    else forgetPayment(storeSlug, token);
  }, [open, storeSlug, token]);

  // The shop may have checked the payment while this page sat in the background.
  const refresh = useCallback(async () => {
    const fresh = await getPayPage(token).catch(() => null);
    if (fresh) setData(fresh);
  }, [token]);

  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [refresh]);

  const run = async (action: () => Promise<PayResult>) => {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.ok) {
        await refresh();
        return;
      }
      const texts = {
        trx: t.onlinePay.errTrx,
        duplicate: t.onlinePay.errDuplicate,
        image: t.onlinePay.errImage,
        expired: t.onlinePay.errExpired,
        failed: t.onlinePay.errFailed,
      };
      setError(texts[result.error]);
    } catch {
      setError(t.onlinePay.errFailed);
    } finally {
      setBusy(false);
    }
  };

  const onPickFile = async (picked: File | undefined) => {
    if (!picked) return;
    setFile(picked);
    setReading("busy");
    setShotAmount(null);
    setWrongAmount(null);
    try {
      const { trxId: found, amounts } = await readScreenshot(picked);
      if (found) setTrxId(found);
      setReading(found ? "ok" : "fail");
      const off = mismatchedAmount(data.amount, amounts);
      setWrongAmount(off);
      // Send the amount that was read: the one that matches, or else the one that does not.
      setShotAmount(off ?? (amounts.find((value) => Math.abs(value - data.amount) < 0.5) ?? null));
    } catch {
      setReading("fail");
    }
  };

  const submit = () => {
    const form = new FormData();
    form.set("trxId", trxId);
    form.set("method", shown);
    if (file) form.set("file", file);
    if (file && shotAmount != null) form.set("shotAmount", String(shotAmount));
    return run(() => submitPaymentProof(token, form));
  };

  const copyNumber = async (number: string) => {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const rest = data.total - (data.status === "switched_cod" ? 0 : data.amount);
  const { bkash, qr } = data.options;
  const shown: OnlineMethod = method === "bangla_qr" ? (qr ? "bangla_qr" : "bkash") : bkash ? "bkash" : "bangla_qr";

  if (data.status !== "waiting" && data.status !== "not_found") {
    const titles = {
      submitted: t.onlinePay.submittedTitle,
      received: t.onlinePay.receivedTitle,
      switched_cod: t.onlinePay.codTitle,
      cancelled: t.onlinePay.cancelledTitle,
    };
    return (
      <div className="mx-auto max-w-md px-4 pt-6 pb-28">
        <div className={`${card} space-y-2 text-center`}>
          <h1 className="text-lg font-bold">{titles[data.status]}</h1>
          <p className="text-sm text-muted-foreground">
            {t.onlinePay.order} #{data.orderNumber}
          </p>
          {data.status === "submitted" && (
            <p className="text-sm">
              {t.onlinePay.submittedDesc} <span className="font-mono">{data.trxId}</span>
            </p>
          )}
          {data.status !== "cancelled" && rest > 0 && (
            <p className="text-sm font-semibold">
              {t.onlinePay.restOnDelivery}: ৳{n(rest)}
            </p>
          )}
          <Link href={`${storeBase(storeSlug)}/shop`} className={primaryButton}>
            {t.onlinePay.backToShop}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-3 px-4 pt-6 pb-28">
      <p className="rounded-xl border border-green-300 bg-green-50 px-3 py-2 text-xs text-green-900">
        {t.onlinePay.order} #{data.orderNumber}. {t.onlinePay.orderSaved}
      </p>
      {data.status === "not_found" && (
        <p className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{t.onlinePay.notFound}</p>
      )}

      <div className="text-center">
        <p className="text-xs text-muted-foreground">{t.onlinePay.payNowAmount}</p>
        <p className="text-3xl font-bold">৳{n(data.amount)}</p>
        {rest > 0 && (
          <p className="text-xs text-muted-foreground">
            {t.onlinePay.restOnDelivery}: ৳{n(rest)}
          </p>
        )}
      </div>

      {bkash && qr && (
        <div className="grid grid-cols-2 gap-2">
          {(["bkash", "bangla_qr"] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={shown === id}
              onClick={() => setMethod(id)}
              className={`rounded-xl border-2 py-2 text-sm font-semibold ${shown === id ? "border-primary bg-primary/5" : "border-border"}`}
            >
              {id === "bkash" ? "bKash" : "Bangla QR"}
            </button>
          ))}
        </div>
      )}

      {shown === "bkash" && bkash && (
        <div className={card}>
          <p className="text-xs text-muted-foreground">
            {bkash.type === "merchant" ? t.onlinePay.merchantNumber : t.onlinePay.personalNumber}
          </p>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xl font-bold tracking-wide">{bkash.number}</span>
            <button type="button" onClick={() => copyNumber(bkash.number)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold">
              {copied ? t.onlinePay.copied : t.onlinePay.copy}
            </button>
          </div>
          <p className="mt-2 text-sm">{bkash.type === "merchant" ? t.onlinePay.stepPayment : t.onlinePay.stepSendMoney}</p>
        </div>
      )}

      {shown === "bangla_qr" && qr && (
        <div className={`${card} space-y-3 text-center`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.url} alt="Bangla QR" className="mx-auto max-h-80 w-full object-contain" />
          {qr.name && <p className="text-sm font-semibold">{qr.name}</p>}
          <a href={`${qr.url}?download=bangla-qr.webp`} download className={plainButton}>
            {t.onlinePay.saveQr}
          </a>
          <p className="text-left text-sm">{t.onlinePay.qrSteps}</p>
        </div>
      )}

      <div className={`${card} space-y-3`}>
        <label className="block cursor-pointer rounded-xl border border-dashed border-border px-3 py-4 text-center">
          <span className="block text-sm font-semibold">{file ? `✓ ${file.name}` : t.onlinePay.uploadShot}</span>
          <span className="block text-xs text-muted-foreground">{t.onlinePay.uploadHint}</span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => onPickFile(e.target.files?.[0])} />
        </label>
        {reading !== "idle" && (
          <p role="status" className="text-xs text-muted-foreground">
            {reading === "busy" ? t.onlinePay.reading : reading === "ok" ? t.onlinePay.readOk : t.onlinePay.readFail}
          </p>
        )}
        {wrongAmount != null && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {t.onlinePay.amountWarnCustomer.replace("{found}", n(wrongAmount)).replace("{need}", n(data.amount))}
          </p>
        )}
        <label className="block text-xs font-semibold">
          {t.onlinePay.trxLabel}
          <input
            value={trxId}
            onChange={(e) => setTrxId(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={30}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-base"
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="button" className={primaryButton} disabled={busy || !trxId.trim()} onClick={submit}>
        {busy ? t.onlinePay.submitting : t.onlinePay.submit}
      </button>
      {data.options.codEnabled && (
        <button type="button" className={plainButton} disabled={busy} onClick={() => run(() => switchToCashOnDelivery(token))}>
          {t.onlinePay.payCodInstead}
        </button>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Link2, MessageCircle, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createOrderPaymentLink, type OrderOnlineState } from "@/lib/queries/onlinePayment/owner";
import { getCheckoutPaymentOptions } from "@/lib/queries/onlinePayment/settings";
import { getAuthenticatedStoreSlug } from "@/lib/queries/onlinePayment/storeSlug";
import type { PayPart } from "@/lib/queries/onlinePayment/types";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

interface OrderPaymentLinkCardProps {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  orderStatus: string;
  paymentStatus: string;
  shippingFee: number;
  /** What is still unpaid on the order. */
  stillDue: number;
  /** The order's online payment, if it already has one. */
  existing: OrderOnlineState | undefined;
  onChanged: () => void;
}

/** wa.me wants the number with the country code and nothing else. */
const waNumber = (phone: string) => phone.replace(/\D/g, "").replace(/^0/, "880");

/**
 * Lets the shop ask for payment online on an order that exists already, for example the delivery charge in advance
 * on a cash on delivery order. Makes the same private pay link a checkout order gets, to copy or send on WhatsApp.
 */
export function OrderPaymentLinkCard({
  orderId,
  orderNumber,
  customerName,
  customerPhone,
  orderStatus,
  paymentStatus,
  shippingFee,
  stillDue,
  existing,
  onChanged,
}: OrderPaymentLinkCardProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [slug, setSlug] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [part, setPart] = useState<PayPart>(shippingFee > 0 && shippingFee < stillDue ? "delivery" : "full");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ token: string; amount: number; part: PayPart } | null>(null);
  const [copied, setCopied] = useState(false);

  // Only shops that have the feature and switched bKash or Bangla QR on are offered this.
  useEffect(() => {
    let cancelled = false;
    getAuthenticatedStoreSlug()
      .then(async (found) => {
        if (!found || cancelled) return;
        setSlug(found);
        const options = await getCheckoutPaymentOptions(found);
        if (!cancelled) setEnabled(!!(options.bkash || options.qr));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const closed = orderStatus === "cancelled" || orderStatus === "returned" || paymentStatus === "paid" || stillDue <= 0.01;
  const openLink = !!existing && !["switched_cod", "cancelled"].includes(existing.status);
  const canCreate = enabled && !closed && existing?.status !== "received" && !openLink;

  const payUrl = (token: string) => `${window.location.origin}/${slug}/pay/${token}`;

  // "Other amount" must be more than nothing and less than what is due (asking for all of it is the full amount).
  const customValue = Number(custom);
  const customValid = Number.isFinite(customValue) && customValue >= 1 && customValue < stillDue;

  const create = async () => {
    setBusy(true);
    const res = await createOrderPaymentLink(orderId, part, part === "advance" ? customValue : undefined);
    setBusy(false);
    if (!res.ok || !res.data) {
      toast.error(res.ok ? "Could not create the payment link." : res.error);
      return;
    }
    setCreated(res.data);
    onChanged();
  };

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(payUrl(token));
      setCopied(true);
      toast.success(t.onlinePay.linkCopied);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t.onlinePay.copy);
    }
  };

  const whatsApp = (token: string, amount: number) => {
    const message = t.onlinePay.linkMessage
      .replace("{name}", customerName.trim().split(/\s+/)[0] || "")
      .replace("{order}", orderNumber)
      .replace("{amount}", n(amount));
    return `https://wa.me/${waNumber(customerPhone)}?text=${encodeURIComponent(`${message} ${payUrl(token)}`)}`;
  };

  if (created) {
    const rest = Math.max(0, stillDue - created.amount);
    return (
      <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4">
        <div className="flex items-center gap-2 font-semibold text-emerald-900">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check className="h-4 w-4" />
          </span>
          {t.onlinePay.payLinkReady} · ৳{n(created.amount)}
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2">
          <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input readOnly value={payUrl(created.token)} aria-label={t.onlinePay.copyLink} className="min-w-0 flex-1 bg-transparent text-xs" onFocus={(e) => e.currentTarget.select()} />
        </div>
        <p className="text-xs text-emerald-900">
          {t.onlinePay.payLinkShare}.{rest > 0.01 ? ` ${t.onlinePay.payLinkRestCod}` : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => copy(created.token)}>
            {copied ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />}
            {t.onlinePay.copyLink}
          </Button>
          {customerPhone && (
            <a
              href={whatsApp(created.token, created.amount)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-md bg-white px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              {t.onlinePay.whatsapp}
            </a>
          )}
        </div>
      </div>
    );
  }

  if (!canCreate) return null;

  const options: { id: PayPart; label: string; amount: number }[] = [
    ...(shippingFee > 0 && shippingFee < stillDue ? [{ id: "delivery" as const, label: t.onlinePay.partDelivery, amount: shippingFee }] : []),
    { id: "full", label: t.onlinePay.partFull, amount: stillDue },
  ];
  const otherOn = part === "advance";

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Wallet className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold">{t.onlinePay.payLinkTitle}</p>
          <p className="text-sm text-muted-foreground">{t.onlinePay.payLinkHint}</p>
        </div>
      </div>

      <p className="text-xs font-semibold">{t.onlinePay.payLinkChoose}</p>
      <div role="radiogroup" className="grid grid-cols-2 gap-2">
        {options.map((option) => {
          const on = part === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPart(option.id)}
              className={`rounded-xl border p-3 text-left transition-all ${on ? "border-primary bg-primary/5 ring-2 ring-primary/30" : "border-border hover:border-foreground/30"}`}
            >
              <span className="block text-xs text-muted-foreground">{option.label}</span>
              <span className="block text-lg font-bold">৳{n(option.amount)}</span>
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={otherOn}
          onClick={() => setPart("advance")}
          className={`rounded-xl border p-3 text-left transition-all ${otherOn ? "border-primary bg-primary/5 ring-2 ring-primary/30" : "border-border hover:border-foreground/30"}`}
        >
          <span className="block text-xs text-muted-foreground">{t.onlinePay.payLinkOther}</span>
          <span className="block text-lg font-bold">৳ …</span>
        </button>
      </div>

      {otherOn && (
        <label className="block text-xs font-semibold">
          {t.onlinePay.payLinkOtherHint}
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={Math.max(1, Math.floor(stillDue) - 1)}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="৳"
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-base"
          />
        </label>
      )}

      <Button disabled={busy || (otherOn && !customValid)} onClick={create} className="w-full">
        {busy ? t.onlinePay.payLinkCreating : t.onlinePay.payLinkCreate}
      </Button>
    </div>
  );
}

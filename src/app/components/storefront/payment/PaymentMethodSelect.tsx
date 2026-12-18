"use client";

import { Banknote, Check, QrCode, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import type { CheckoutPaymentOptions, OnlineMethod, PayPart } from "@/lib/queries/onlinePayment/types";

export interface PaymentChoice {
  method: "cod" | OnlineMethod;
  part: PayPart;
}

interface PaymentMethodSelectProps {
  options: CheckoutPaymentOptions;
  value: PaymentChoice;
  onChange: (value: PaymentChoice) => void;
  deliveryFee: number;
  /** The order total the shopper sees, to show what is paid now and what is left for delivery. */
  total: number;
}

interface MethodRow {
  id: PaymentChoice["method"];
  label: string;
  hint: string;
  icon: ReactNode;
  chip: string;
}

export function PaymentMethodSelect({ options, value, onChange, deliveryFee, total }: PaymentMethodSelectProps) {
  const t = useTranslation();
  const n = useLocalNum();

  const methods: MethodRow[] = [
    ...(options.codEnabled
      ? [{ id: "cod" as const, label: t.onlinePay.cod, hint: t.onlinePay.codHint, icon: <Banknote className="h-5 w-5" />, chip: "bg-slate-100 text-slate-700" }]
      : []),
    ...(options.bkash
      ? [{ id: "bkash" as const, label: "bKash", hint: t.onlinePay.bkashHint, icon: <span className="text-sm font-black">bK</span>, chip: "bg-pink-100 text-pink-700" }]
      : []),
    ...(options.qr
      ? [{ id: "bangla_qr" as const, label: "Bangla QR", hint: t.onlinePay.qrHint, icon: <QrCode className="h-5 w-5" />, chip: "bg-emerald-100 text-emerald-700" }]
      : []),
  ];

  const online = value.method !== "cod";
  const canSplit = online && options.allowDeliveryOnly && deliveryFee > 0;
  const advance = canSplit && value.part === "delivery";
  const payNow = advance ? deliveryFee : total;
  const rest = Math.max(0, total - payNow);

  return (
    <section aria-labelledby="payment-title" className="space-y-3">
      <h3 id="payment-title" className="flex items-center gap-2 text-lg font-semibold text-foreground">
        <Wallet className="h-5 w-5 text-primary" />
        {t.onlinePay.payTitle}
      </h3>

      <div role="radiogroup" aria-labelledby="payment-title" className="space-y-2">
        {methods.map((m) => {
          const on = value.method === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ ...value, method: m.id })}
              className={`flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-all duration-200 active:scale-[0.99] ${
                on ? "border-primary ring-2 ring-primary/30 shadow-sm" : "border-border hover:border-foreground/30"
              }`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${m.chip}`}>{m.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">{m.label}</span>
                <span className="block text-xs text-muted-foreground">{m.hint}</span>
              </span>
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"
                }`}
              >
                {on && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>

      {canSplit && (
        <div role="radiogroup" aria-label={t.onlinePay.howMuch} className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          {(["full", "delivery"] as const).map((part) => {
            const on = value.part === part;
            return (
              <button
                key={part}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange({ ...value, part })}
                className={`rounded-full px-3 py-2 text-center text-xs font-semibold transition-all duration-200 ${
                  on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                {part === "full" ? t.onlinePay.fullAmount : `${t.onlinePay.deliveryOnly} ৳${n(deliveryFee)}`}
              </button>
            );
          })}
        </div>
      )}

      {online && (
        <div className="rounded-2xl bg-primary/5 p-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-foreground">{t.onlinePay.payNowAmount}</span>
            <span className="text-xl font-bold text-foreground">৳{n(payNow)}</span>
          </div>
          {rest > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{t.onlinePay.restOnDelivery}</span>
              <span>৳{n(rest)}</span>
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">{t.onlinePay.nextStep}</p>
        </div>
      )}
    </section>
  );
}

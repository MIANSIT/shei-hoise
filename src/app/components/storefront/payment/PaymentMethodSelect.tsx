"use client";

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
}

const rowClass = (on: boolean) =>
  `w-full rounded-xl border-2 px-3 py-2.5 text-left transition-colors ${on ? "border-primary bg-primary/5" : "border-border"}`;

export function PaymentMethodSelect({ options, value, onChange, deliveryFee }: PaymentMethodSelectProps) {
  const t = useTranslation();
  const n = useLocalNum();

  const methods: { id: PaymentChoice["method"]; label: string; hint: string }[] = [
    ...(options.codEnabled ? [{ id: "cod" as const, label: t.onlinePay.cod, hint: t.onlinePay.codHint }] : []),
    ...(options.bkash ? [{ id: "bkash" as const, label: "bKash", hint: t.onlinePay.bkashHint }] : []),
    ...(options.qr ? [{ id: "bangla_qr" as const, label: "Bangla QR", hint: t.onlinePay.qrHint }] : []),
  ];

  return (
    <fieldset className="bg-card border border-border rounded-2xl shadow-lg p-5 space-y-2">
      <legend className="sr-only">{t.onlinePay.payTitle}</legend>
      <p className="text-lg font-semibold text-card-foreground">{t.onlinePay.payTitle}</p>
      {methods.map((m) => (
        <button
          key={m.id}
          type="button"
          aria-pressed={value.method === m.id}
          onClick={() => onChange({ ...value, method: m.id })}
          className={rowClass(value.method === m.id)}
        >
          <span className="block text-sm font-semibold">{m.label}</span>
          <span className="block text-xs text-muted-foreground">{m.hint}</span>
        </button>
      ))}

      {value.method !== "cod" && (
        <div className="pt-1 space-y-2">
          {options.allowDeliveryOnly && deliveryFee > 0 && (
            <>
              <p className="text-xs font-semibold">{t.onlinePay.howMuch}</p>
              <div className="grid grid-cols-2 gap-2">
                {(["full", "delivery"] as const).map((part) => (
                  <button
                    key={part}
                    type="button"
                    aria-pressed={value.part === part}
                    onClick={() => onChange({ ...value, part })}
                    className={`${rowClass(value.part === part)} text-center text-xs font-semibold`}
                  >
                    {part === "full" ? t.onlinePay.fullAmount : `${t.onlinePay.deliveryOnly} ৳${n(deliveryFee)}`}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="text-xs text-muted-foreground">{t.onlinePay.nextStep}</p>
        </div>
      )}
    </fieldset>
  );
}

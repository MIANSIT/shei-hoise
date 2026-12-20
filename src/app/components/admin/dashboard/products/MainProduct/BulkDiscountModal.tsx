"use client";

import { useState } from "react";
import { Button, InputNumber, Modal, Segmented } from "antd";
import { bulkSetDiscount } from "@/lib/queries/products/bulkSetDiscount";
import { discountFor, type BulkDiscountMode } from "@/lib/utils/bulkDiscount";
import { datetimeLocalToIso } from "@/lib/utils/datetimeLocal";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

type Kind = "normal" | "flash";

/** What the preview needs from each selected product. */
export interface DiscountPreviewProduct {
  id: string;
  name: string;
  base_price: number | null;
  product_variants?: { base_price: number | null; variant_name?: string | null }[] | null;
}

interface BulkDiscountModalProps {
  open: boolean;
  products: DiscountPreviewProduct[];
  productIds: string[];
  currencySymbol: string;
  onClose: () => void;
  /** Called after prices were saved, so the list can be refetched. */
  onDone: () => void;
}

const PREVIEW_LIMIT = 5;
const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30";

export function BulkDiscountModal({ open, products, productIds, currencySymbol, onClose, onDone }: BulkDiscountModalProps) {
  const t = useTranslation();
  const d = t.bulkDiscount;
  const n = useLocalNum();
  const notify = useSheiNotification();
  const [kind, setKind] = useState<Kind>("normal");
  const [mode, setMode] = useState<BulkDiscountMode>("percent");
  const [value, setValue] = useState<number | null>(null);
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [saving, setSaving] = useState(false);

  const startsAt = kind === "flash" ? datetimeLocalToIso(starts) : null;
  const endsAt = kind === "flash" ? datetimeLocalToIso(ends) : null;
  const badWindow = Boolean(startsAt && endsAt && new Date(endsAt) <= new Date(startsAt));
  const badPercent = mode === "percent" && value !== null && value >= 100;
  const canSave = value !== null && value > 0 && !badPercent && !badWindow && (kind === "normal" || Boolean(startsAt));

  // One line per selected product; a product with variants shows its first variant.
  const preview = products.slice(0, PREVIEW_LIMIT).map((product) => {
    const variant = product.product_variants?.[0];
    const rows = product.product_variants?.length ? product.product_variants : [product];
    const skipped = value !== null && value > 0 && rows.some((row) => !discountFor(row.base_price, mode, value));
    const mrp = Number((variant ?? product).base_price ?? 0);
    return {
      id: product.id,
      name: variant?.variant_name ? `${product.name} (${variant.variant_name})` : product.name,
      mrp,
      next: value !== null && value > 0 ? discountFor(mrp, mode, value) : null,
      skipped,
    };
  });

  const run = async (action: "set" | "remove") => {
    setSaving(true);
    try {
      const result = await bulkSetDiscount(
        action === "remove"
          ? { action, productIds }
          : { action, productIds, mode, value: value ?? 0, startsAt, endsAt },
      );
      if (!result.success) {
        notify.error(result.error ?? d.failed);
        return;
      }
      const done = (action === "remove" ? d.removed : d.saved).replace("{count}", n(result.updated));
      notify.success(result.skipped > 0 ? `${done} ${d.skipped.replace("{count}", n(result.skipped))}` : done);
      setValue(null);
      setStarts("");
      setEnds("");
      onDone();
      onClose();
    } catch {
      notify.error(d.failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={<span className="text-sm font-bold">{d.title}</span>}
      onCancel={onClose}
      centered
      destroyOnHidden
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button danger type="text" disabled={saving} onClick={() => run("remove")}>
            {d.remove}
          </Button>
          <div className="flex gap-2">
            <Button onClick={onClose} disabled={saving}>
              {t.admin.cancelBtn}
            </Button>
            <Button type="primary" disabled={!canSave} loading={saving} onClick={() => run("set")}>
              {d.apply}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3 pt-2">
        <p className="m-0 text-xs text-muted-foreground">{d.note.replace("{count}", n(productIds.length))}</p>

        <Segmented
          block
          value={kind}
          onChange={(v) => setKind(v as Kind)}
          options={[
            { label: d.normal, value: "normal" },
            { label: d.flash, value: "flash" },
          ]}
        />
        <Segmented
          block
          value={mode}
          onChange={(v) => setMode(v as BulkDiscountMode)}
          options={[
            { label: d.percent, value: "percent" },
            { label: `${d.amount} (${currencySymbol})`, value: "amount" },
          ]}
        />
        <InputNumber
          className="w-full"
          size="large"
          min={0}
          value={value}
          onChange={setValue}
          addonAfter={mode === "percent" ? "%" : currencySymbol}
          aria-label={d.title}
          status={badPercent ? "error" : undefined}
        />

        {kind === "flash" && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-muted-foreground">
                {t.admin.addProductFlashSaleStartLabel}
                <input type="datetime-local" className={INPUT_CLASS} value={starts} onChange={(e) => setStarts(e.target.value)} />
              </label>
              <label className="text-xs font-semibold text-muted-foreground">
                {t.admin.addProductFlashSaleEndLabel}
                <input type="datetime-local" className={INPUT_CLASS} value={ends} onChange={(e) => setEnds(e.target.value)} />
              </label>
            </div>
            <p className={`m-0 text-xs ${badWindow ? "text-destructive" : "text-muted-foreground"}`}>
              {badWindow ? d.badWindow : d.flashHint}
            </p>
          </>
        )}

        {value !== null && value > 0 && !badPercent && (
          <ul className="m-0 list-none space-y-1 rounded-lg bg-muted/60 p-3 text-xs">
            {preview.map((row) => (
              <li key={row.id} className="flex justify-between gap-3">
                <span className="truncate">{row.name}</span>
                {row.skipped || !row.next ? (
                  <span className="shrink-0 text-destructive">{d.willSkip}</span>
                ) : (
                  <span className="shrink-0">
                    <s className="text-muted-foreground">
                      {currencySymbol}
                      {n(row.mrp)}
                    </s>{" "}
                    <b>
                      {currencySymbol}
                      {n(row.next.discounted_price)}
                    </b>
                  </span>
                )}
              </li>
            ))}
            {productIds.length > preview.length && (
              <li className="text-muted-foreground">{d.more.replace("{count}", n(productIds.length - preview.length))}</li>
            )}
          </ul>
        )}
      </div>
    </Modal>
  );
}

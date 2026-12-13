"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, App, Button, DatePicker, Drawer, Empty, Grid, Input, Modal, Spin } from "antd";
import { LockOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useTranslation } from "@/lib/hook/useTranslation";
import {
  deleteCustomerPayments,
  getPaymentHistory,
  previewDeletePayments,
  updateCustomerPayments,
  type DeletePreview,
  type PaymentEntry,
  type PaymentHistory,
} from "@/lib/queries/customers/paymentHistory";
import { PAYMENT_LABELS } from "@/lib/utils/paymentLabels";
import { SPLIT_METHODS } from "@/lib/utils/paymentSplit";

export interface PaymentHistoryCustomer {
  id: string;
  name: string;
  phone?: string | null;
}

interface PaymentHistoryDrawerProps {
  /** Null keeps the drawer closed. */
  customer: PaymentHistoryCustomer | null;
  onClose: () => void;
  /** Called after a payment was edited or deleted, so the page behind can reload. */
  onChanged?: () => void;
}

/** Every due collection of one customer, with fixes for a wrong method, date or amount. */
export function PaymentHistoryDrawer({ customer, onClose, onChanged }: PaymentHistoryDrawerProps) {
  const t = useTranslation().admin;
  const screens = Grid.useBreakpoint();
  return (
    <Drawer
      open={!!customer}
      onClose={onClose}
      size={screens.md ? 620 : "100%"}
      destroyOnHidden
      title={
        <div>
          <p className="text-base font-semibold">{t.phTitle}</p>
          <p className="text-xs font-normal text-muted-foreground">
            {[customer?.name, customer?.phone].filter(Boolean).join(" · ")}
          </p>
        </div>
      }
    >
      {customer && <History key={customer.id} customerId={customer.id} onChanged={onChanged} />}
    </Drawer>
  );
}

interface EditState {
  entry: PaymentEntry;
  method: string;
  date: string;
  notes: string;
}

function History({ customerId, onChanged }: { customerId: string; onChanged?: () => void }) {
  const t = useTranslation().admin;
  const { notification } = App.useApp();
  const { storeId } = useCurrentUser();
  const { can } = usePermissions();
  const { icon } = useUserCurrencyIcon();
  const currency = typeof icon === "string" ? icon : "৳";
  const money = (amount: number) => `${currency}${amount.toFixed(2)}`;
  const methodName = (method: string) => PAYMENT_LABELS[method] || method;
  const day = (date: string) => dayjs(date).format("DD MMM YYYY");

  const [history, setHistory] = useState<PaymentHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [edit, setEdit] = useState<EditState | null>(null);
  const [removal, setRemoval] = useState<{ entry: PaymentEntry; preview: DeletePreview } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!storeId) return;
    const res = await getPaymentHistory(storeId, customerId);
    if ("error" in res) setError(res.error);
    else setHistory(res.data);
  }, [storeId, customerId]);

  useEffect(() => {
    load();
  }, [load]);

  const fail = (message: string) => notification.error({ title: t.phFailed, description: message });

  const finish = async (message: string) => {
    notification.success({ title: message });
    setEdit(null);
    setRemoval(null);
    await load();
    onChanged?.();
  };

  const save = async () => {
    if (!storeId || !edit) return;
    setBusy("save");
    const res = await updateCustomerPayments({
      storeId,
      customerId,
      ids: edit.entry.ids,
      method: edit.method,
      date: edit.date,
      notes: edit.notes,
    });
    setBusy(null);
    if ("error" in res) fail(res.error);
    else await finish(t.phSaved);
  };

  const askDelete = async (entry: PaymentEntry) => {
    if (!storeId) return;
    setBusy(entry.ids[0]);
    const res = await previewDeletePayments(storeId, customerId, entry.ids);
    setBusy(null);
    if ("error" in res) fail(res.error);
    else setRemoval({ entry, preview: res.data });
  };

  const confirmDelete = async () => {
    if (!storeId || !removal) return;
    setBusy("delete");
    const res = await deleteCustomerPayments(storeId, customerId, removal.entry.ids);
    setBusy(null);
    if ("error" in res) fail(res.error);
    else await finish(t.phDeleted);
  };

  if (error) return <Alert type="warning" showIcon title={error} />;
  if (!history) {
    return (
      <div className="flex justify-center p-10">
        <Spin />
      </div>
    );
  }

  const canEdit = can("customers.edit_payment");
  const last = history.entries.find((e) => !e.locked);
  const stat = (label: string, value: string, tone = "text-foreground") => (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-lg font-bold ${tone}`}>{value}</p>
    </div>
  );
  const line = (label: string, value: string) => (
    <div className="flex justify-between gap-3 border-t border-dashed border-border py-1 text-xs">
      <span className="break-all">{label}</span>
      <span className="shrink-0">{value}</span>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {stat(t.phDueNow, money(history.due), history.due > 0 ? "text-amber-600" : "text-emerald-600")}
        {stat(t.phCollected, money(history.collected))}
        {stat(t.phLast, last ? day(last.date) : "—")}
      </div>

      {history.entries.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.phNone} />}

      {history.entries.map((entry, index) => {
        const key = entry.ids[0];
        return (
          <div key={key}>
            {entry.date !== history.entries[index - 1]?.date && (
              <p className="mb-1 text-xs font-semibold text-muted-foreground">{day(entry.date)}</p>
            )}
            <div className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold text-foreground">{money(entry.amount)}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{methodName(entry.method)}</span>
                </div>
                {entry.locked ? (
                  <span className="text-xs text-muted-foreground">
                    <LockOutlined /> {t.phLocked}
                  </span>
                ) : (
                  canEdit && (
                    <div className="flex gap-2">
                      <Button
                        size="small"
                        onClick={() => setEdit({ entry, method: entry.method, date: entry.date, notes: entry.notes })}
                      >
                        {t.phEdit}
                      </Button>
                      <Button size="small" danger loading={busy === key} onClick={() => askDelete(entry)}>
                        {t.phDelete}
                      </Button>
                    </div>
                  )
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {[dayjs(entry.createdAt).format("h:mm A"), entry.by || t.phOwner, entry.notes]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <Button
                type="link"
                size="small"
                className="!p-0"
                aria-expanded={!!open[key]}
                onClick={() => setOpen((prev) => ({ ...prev, [key]: !prev[key] }))}
              >
                {open[key] ? "▾ " : "▸ "}
                {entry.invoices.length > 1
                  ? t.phSplit.replace("{n}", String(entry.invoices.length))
                  : entry.invoices[0].orderNumber
                    ? `#${entry.invoices[0].orderNumber}`
                    : t.phNoInvoice}
              </Button>
              {open[key] &&
                entry.invoices.map((invoice, i) => (
                  <div key={entry.ids[i]}>
                    {line(invoice.orderNumber ? `#${invoice.orderNumber}` : t.phNoInvoice, money(invoice.amount))}
                  </div>
                ))}
            </div>
          </div>
        );
      })}

      <Modal
        open={!!edit}
        title={t.phEditTitle}
        okText={t.phSave}
        cancelText={t.phCancel}
        confirmLoading={busy === "save"}
        onOk={save}
        onCancel={() => setEdit(null)}
        destroyOnHidden
      >
        {edit && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{money(edit.entry.amount)}</p>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">{t.phMethod}</p>
              <div className="flex flex-wrap gap-2">
                {[...new Set([...SPLIT_METHODS, edit.entry.method])].filter(Boolean).map((m) => (
                  <Button
                    key={m}
                    shape="round"
                    type={edit.method === m ? "primary" : "default"}
                    aria-pressed={edit.method === m}
                    onClick={() => setEdit({ ...edit, method: m })}
                  >
                    {methodName(m)}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">{t.phDate}</p>
              <DatePicker
                className="w-full"
                aria-label={t.phDate}
                allowClear={false}
                value={dayjs(edit.date)}
                disabledDate={(d) => d.isAfter(dayjs(), "day")}
                onChange={(d) => d && setEdit({ ...edit, date: d.format("YYYY-MM-DD") })}
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">{t.phNote}</p>
              <Input
                aria-label={t.phNote}
                value={edit.notes}
                onChange={(e) => setEdit({ ...edit, notes: e.target.value })}
              />
            </div>
            <Alert type="info" title={t.phWrongAmount} />
          </div>
        )}
      </Modal>

      <Modal
        open={!!removal}
        title={t.phDeleteTitle}
        okText={t.phDeleteConfirm}
        okButtonProps={{ danger: true }}
        cancelText={t.phKeep}
        confirmLoading={busy === "delete"}
        onOk={confirmDelete}
        onCancel={() => setRemoval(null)}
        destroyOnHidden
      >
        {removal && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {money(removal.entry.amount)} · {methodName(removal.entry.method)} · {day(removal.entry.date)}
            </p>
            {line(t.phDueChange, `${money(removal.preview.dueBefore)} → ${money(removal.preview.dueAfter)}`)}
            {removal.preview.reopened.map((order) => (
              <div key={order.orderNumber}>
                {line(`#${order.orderNumber}`, t.phUnpaidAgain.replace("{amount}", money(order.due)))}
              </div>
            ))}
            <Alert
              type="warning"
              title={t.phDeleteNote
                .replace("{date}", day(removal.entry.date))
                .replace("{amount}", money(removal.entry.amount))}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

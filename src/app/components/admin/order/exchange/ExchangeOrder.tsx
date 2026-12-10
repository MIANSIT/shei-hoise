"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Alert, App, Button, Card, Checkbox, Empty, Input, InputNumber, Result, Segmented, Select, Spin } from "antd";
import { ArrowLeftOutlined, DeleteOutlined, PrinterOutlined } from "@ant-design/icons";
import ReceiptPreviewModal from "@/app/components/admin/order/quick-sale/ReceiptPreviewModal";
import { useBranches } from "@/lib/context/BranchContext";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { useInvoiceData } from "@/lib/hook/useInvoiceData";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { createExchange, getExchangeSource, type ExchangeSource } from "@/lib/queries/orders/exchangeOrder";
import { getProductsWithVariants } from "@/lib/queries/products/getProductsWithVariants";
import { supabase } from "@/lib/supabase";
import { PaymentMethod, ProductStatus } from "@/lib/types/enums";
import type { StoreOrder } from "@/lib/types/order";
import { roundMoney } from "@/lib/utils/exchange";
import { getEffectivePrice } from "@/lib/utils/getEffectivePrice";
import { PAYMENT_LABELS } from "@/lib/utils/paymentLabels";
import { SPLIT_METHODS } from "@/lib/utils/paymentSplit";
import { buildReceiptPdfSetForOrder } from "@/lib/utils/receiptFromOrder";
import type { ReceiptPdfSet } from "@/lib/utils/generateReceiptPdf";

/** A product or variant that can be given as a replacement. */
interface Choice {
  key: string;
  productId: string;
  variantId: string | null;
  label: string;
  price: number;
  stock: number;
}

interface ReturnPick {
  quantity: number;
  damaged: boolean;
}

interface ExchangeOrderProps {
  orderNumber: string;
}

/** Take items back from a delivered order, give replacements, and settle only the difference — now or as a due. */
export function ExchangeOrder({ orderNumber }: ExchangeOrderProps) {
  const t = useTranslation().admin;
  const { notification } = App.useApp();
  const { storeId } = useCurrentUser();
  const { can } = usePermissions();
  const { storeData } = useInvoiceData({ storeId: storeId ?? undefined });
  const { enabled: branchesOn, workBranchId, branches } = useBranches();
  const { icon } = useUserCurrencyIcon();
  const currency = typeof icon === "string" ? icon : "৳";

  const [source, setSource] = useState<ExchangeSource | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [returns, setReturns] = useState<Record<string, ReturnPick>>({});
  const [added, setAdded] = useState<{ key: string; quantity: number }[]>([]);
  const [method, setMethod] = useState<string>(PaymentMethod.CASH);
  const [splitAmounts, setSplitAmounts] = useState<Record<string, number | null>>({});
  const [discountInput, setDiscountInput] = useState(0);
  const [payLater, setPayLater] = useState(false);
  const [receivedInput, setReceivedInput] = useState(0);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [savedMoney, setSavedMoney] = useState({ total: 0, due: 0, offDue: 0 });
  const [saving, setSaving] = useState(false);
  const [savedNumber, setSavedNumber] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptPdfSet | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [printing, setPrinting] = useState(false);

  // The counter the exchange happens at: the selected branch, else the order's own.
  const branchId = branchesOn ? workBranchId || source?.branchId || null : null;
  const money = (amount: number) => `${currency}${amount.toFixed(2)}`;

  useEffect(() => {
    if (!storeId) return;
    getExchangeSource(storeId, orderNumber).then((res) => {
      if ("error" in res) setLoadError(res.error);
      else setSource(res.data);
    });
  }, [storeId, orderNumber]);

  useEffect(() => {
    if (!storeId || !source) return;
    let cancelled = false;
    Promise.all([
      getProductsWithVariants({ storeId, status: ProductStatus.ACTIVE, withCounts: false, branchId }),
      // Bundles where the customer picks parts have no picker here, so they are not offered.
      supabase.from("bundle_items").select("bundle_product_id").not("option_group_id", "is", null),
    ])
      .then(([res, optional]) => {
        if (cancelled) return;
        const withOptions = new Set((optional.data ?? []).map((row) => row.bundle_product_id as string));
        setChoices(
          res.data.filter((product) => !withOptions.has(product.id)).flatMap((product): Choice[] => {
            const variants = product.product_variants.filter((v) => v.is_active);
            if (variants.length === 0) {
              return [
                {
                  key: product.id,
                  productId: product.id,
                  variantId: null,
                  label: product.name,
                  price: getEffectivePrice({
                    base_price: product.base_price ?? 0,
                    discounted_price: product.discounted_price,
                    sale_starts_at: product.sale_starts_at,
                    sale_ends_at: product.sale_ends_at,
                  }).price,
                  stock: product.product_inventory[0]?.quantity_available ?? 0,
                },
              ];
            }
            return variants.map((variant) => ({
              key: `${product.id}:${variant.id}`,
              productId: product.id,
              variantId: variant.id,
              label: `${product.name} (${variant.variant_name ?? ""})`,
              price: getEffectivePrice({
                base_price: variant.base_price ?? 0,
                discounted_price: variant.discounted_price,
              }).price,
              stock: variant.product_inventory[0]?.quantity_available ?? 0,
            }));
          }),
        );
      })
      .catch((error) => console.error("Failed to load products for exchange:", error));
    return () => {
      cancelled = true;
    };
  }, [storeId, source, branchId]);

  const choiceByKey = useMemo(() => new Map(choices.map((c) => [c.key, c])), [choices]);

  const returnedValue = (source?.lines ?? []).reduce(
    (sum, line) => sum + roundMoney(line.unitCredit * (returns[line.itemId]?.quantity ?? 0)),
    0,
  );
  const newValue = added.reduce(
    (sum, item) => sum + roundMoney((choiceByKey.get(item.key)?.price ?? 0) * item.quantity),
    0,
  );
  // Never more than the new items cost, also after some are removed.
  const discount = Math.min(discountInput, newValue);
  const difference = roundMoney(newValue - discount - returnedValue);
  // Money owed to the customer comes off their due on this order first.
  const offDue = difference < 0 ? roundMoney(Math.min(source?.orderDue ?? 0, -difference)) : 0;
  const givenBack = difference < 0 ? roundMoney(-difference - offDue) : 0;
  const later = difference > 0 && payLater;
  // What changes hands now, when it is a fixed amount.
  const fixedAmount = difference > 0 ? difference : givenBack;
  const isSplit = method === PaymentMethod.SPLIT && (later || fixedAmount > 0);
  const splitParts = SPLIT_METHODS.map((m) => ({ method: m, amount: roundMoney(splitAmounts[m] ?? 0) })).filter(
    (part) => part.amount > 0,
  );
  const splitTotal = roundMoney(splitParts.reduce((sum, part) => sum + part.amount, 0));
  const splitLeft = roundMoney(fixedAmount - splitTotal);
  // Paying later, the parts are what was received now, so they only must not go over the difference.
  const splitReady = !isSplit || (splitParts.length >= 2 && (later ? splitLeft >= 0 : splitLeft === 0));
  const receivedNow = later ? Math.min(isSplit ? splitTotal : receivedInput, difference) : fixedAmount;
  const newDue = later ? roundMoney(difference - receivedNow) : 0;
  const needsCustomer = newDue > 0 && !source?.hasCustomer;
  const customerReady = !needsCustomer || (customerName.trim() !== "" && customerPhone.trim() !== "");
  const showMethod = fixedAmount > 0 && (!later || isSplit || receivedNow > 0);
  const hasReturn = Object.values(returns).some((r) => r.quantity > 0);

  const setPick = (itemId: string, change: Partial<ReturnPick>) =>
    setReturns((prev) => {
      const current = prev[itemId] ?? { quantity: 0, damaged: false };
      return { ...prev, [itemId]: { ...current, ...change } };
    });

  const addItem = (key: string) =>
    setAdded((prev) => (prev.some((i) => i.key === key) ? prev : [...prev, { key, quantity: 1 }]));

  const confirm = async () => {
    if (!storeId || !source) return;
    setSaving(true);
    // Same order-number shape as Quick Sale.
    const now = new Date();
    const date = `${now.getFullYear().toString().slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const tag = (storeData?.store_name || "STORE").replace(/\s+/g, "").toUpperCase().slice(0, 10);
    const uid = crypto.randomUUID().replace(/-/g, "").substring(0, 5).toUpperCase();

    const result = await createExchange({
      storeId,
      orderId: source.orderId,
      orderNumber: `${tag}-${date}-${uid}`,
      paymentMethod: method,
      ...(isSplit ? { paymentSplit: splitParts } : {}),
      ...(later ? { paidNow: receivedNow } : {}),
      ...(needsCustomer ? { customerName, customerPhone } : {}),
      discount,
      branchId,
      returns: Object.entries(returns)
        .filter(([, pick]) => pick.quantity > 0)
        .map(([itemId, pick]) => ({ itemId, quantity: pick.quantity, damaged: pick.damaged })),
      items: added.flatMap((item) => {
        const choice = choiceByKey.get(item.key);
        return choice
          ? [{ productId: choice.productId, variantId: choice.variantId, quantity: item.quantity }]
          : [];
      }),
    }).catch((error: unknown) => ({
      success: false as const,
      error: error instanceof Error ? error.message : t.exFailed,
    }));
    setSaving(false);
    if (result.success) {
      setSavedMoney({ total: result.total, due: result.due, offDue: result.offDue });
      setSavedNumber(result.orderNumber);
    } else notification.error({ title: t.exFailed, description: result.error });
  };

  const printReceipt = async () => {
    if (!storeData || !savedNumber) return;
    setPrinting(true);
    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*, order_items (*)")
        .eq("store_id", storeData.id)
        .eq("order_number", savedNumber)
        .single();
      if (error) throw new Error(error.message);
      setReceipt(
        await buildReceiptPdfSetForOrder(
          data as StoreOrder,
          storeData,
          // What was received now, so the receipt shows the right due.
          savedMoney.due > 0 ? roundMoney(savedMoney.total - savedMoney.due) : 0,
          currency,
          branchesOn ? branches.find((b) => b.id === data.branch_id) : null,
        ),
      );
      setReceiptOpen(true);
    } catch (error) {
      notification.error({
        title: t.exFailed,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setPrinting(false);
    }
  };

  const backLink = (
    <Link href="/dashboard/orders" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <ArrowLeftOutlined /> {t.exBack}
    </Link>
  );

  if (loadError) {
    return (
      <div className="space-y-4 p-4">
        {backLink}
        <Alert type="warning" showIcon title={loadError} />
      </div>
    );
  }
  if (!source) {
    return (
      <div className="flex justify-center p-10">
        <Spin />
      </div>
    );
  }

  if (savedNumber) {
    return (
      <>
        <Result
          status="success"
          title={t.exDone.replace("{n}", savedNumber)}
          subTitle={[
            savedMoney.due > 0 ? t.exDoneDue.replace("{amount}", money(savedMoney.due)) : "",
            savedMoney.offDue > 0 ? t.exDoneOffDue.replace("{amount}", money(savedMoney.offDue)) : "",
            savedMoney.offDue > 0 && -savedMoney.total > savedMoney.offDue
              ? t.exDoneGiveBack.replace("{amount}", money(roundMoney(-savedMoney.total - savedMoney.offDue)))
              : "",
            t.exDoneBody,
          ]
            .filter(Boolean)
            .join(" ")}
          extra={[
            <Button key="print" type="primary" icon={<PrinterOutlined />} loading={printing} onClick={printReceipt}>
              {t.exPrint}
            </Button>,
            <Link key="back" href="/dashboard/orders">
              <Button>{t.exBack}</Button>
            </Link>,
          ]}
        />
        <ReceiptPreviewModal
          open={receiptOpen}
          pdfBlob={receipt?.combined ?? null}
          customerCopyBlob={receipt?.customerCopy ?? null}
          shopCopyBlob={receipt?.shopCopy ?? null}
          fileName={`${savedNumber}.pdf`}
          onClose={() => setReceiptOpen(false)}
        />
      </>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-3 sm:p-6">
      {backLink}
      <div>
        <h1 className="text-xl font-semibold text-foreground">{t.exTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.exSubtitle.replace("{n}", source.orderNumber)}</p>
        <p className="text-sm text-muted-foreground">
          {source.customerName} {source.customerPhone !== "N/A" ? source.customerPhone : ""}
        </p>
        {source.orderDue > 0 && (
          <Alert className="mt-2" type="warning" showIcon title={t.exOwes.replace("{amount}", money(source.orderDue))} />
        )}
      </div>

      <Card title={t.exReturning} size="small">
        <ul className="divide-y divide-border">
          {source.lines.map((line) => {
            const left = line.soldQuantity - line.returnedQuantity;
            const pick = returns[line.itemId];
            const label = line.variantName ? `${line.name} (${line.variantName})` : line.name;
            return (
              <li key={line.itemId} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.exSold.replace("{sold}", String(line.soldQuantity))}
                    {" · "}
                    {line.isGift ? t.exFree : t.exEach.replace("{price}", money(line.unitCredit))}
                    {line.returnedQuantity > 0
                      ? ` · ${t.exAlready.replace("{n}", String(line.returnedQuantity))}`
                      : ""}
                  </p>
                  {(pick?.quantity ?? 0) > 0 && (
                    <Checkbox
                      checked={pick.damaged}
                      onChange={(e) => setPick(line.itemId, { damaged: e.target.checked })}
                    >
                      <span className="text-xs">{t.exDamaged}</span>
                    </Checkbox>
                  )}
                </div>
                <InputNumber
                  aria-label={label}
                  min={0}
                  max={left}
                  precision={0}
                  disabled={left < 1}
                  value={pick?.quantity ?? 0}
                  onChange={(value) => setPick(line.itemId, { quantity: value ?? 0 })}
                />
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title={t.exNewItems} size="small">
        <p className="mb-2 text-xs text-muted-foreground">{t.exNewHint}</p>
        <Select<string>
          className="w-full"
          showSearch
          value={null}
          placeholder={t.exSearch}
          optionFilterProp="label"
          onChange={addItem}
          options={choices.map((c) => ({
            value: c.key,
            label: `${c.label} · ${money(c.price)} · ${c.stock}`,
            disabled: c.stock < 1,
          }))}
        />
        {added.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.exNoNew} />
        ) : (
          <ul className="divide-y divide-border">
            {added.map((item) => {
              const choice = choiceByKey.get(item.key);
              if (!choice) return null;
              return (
                <li key={item.key} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{choice.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.exEach.replace("{price}", money(choice.price))}
                    </p>
                  </div>
                  <InputNumber
                    aria-label={choice.label}
                    min={1}
                    max={choice.stock}
                    precision={0}
                    value={item.quantity}
                    onChange={(value) =>
                      setAdded((prev) =>
                        prev.map((i) => (i.key === item.key ? { ...i, quantity: value ?? 1 } : i)),
                      )
                    }
                  />
                  <Button
                    type="text"
                    danger
                    aria-label={`${t.orderDeleteAction}: ${choice.label}`}
                    icon={<DeleteOutlined />}
                    onClick={() => setAdded((prev) => prev.filter((i) => i.key !== item.key))}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card size="small">
        <div className="space-y-2 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>{t.exNewValue}</span>
            <span>{money(newValue)}</span>
          </div>
          {added.length > 0 && can("pos.discount") && (
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>{t.exDiscount}</span>
              <InputNumber
                aria-label={t.exDiscount}
                min={0}
                max={newValue}
                prefix={currency}
                value={discount}
                onChange={(value) => setDiscountInput(value ?? 0)}
              />
            </div>
          )}
          <div className="flex justify-between text-muted-foreground">
            <span>{t.exReturnedValue}</span>
            <span>−{money(returnedValue)}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-lg font-semibold text-foreground">
            <span>{difference > 0 ? t.exPays : offDue > 0 ? t.exOwedBack : difference < 0 ? t.exGiveBack : t.exEven}</span>
            <span>{money(Math.abs(difference))}</span>
          </div>
          {offDue > 0 && (
            <>
              <div className="flex justify-between text-muted-foreground">
                <span>{t.exOffDue}</span>
                <span>{money(offDue)}</span>
              </div>
              <div className="flex justify-between font-medium text-foreground">
                <span>{t.exCashBack}</span>
                <span>{money(givenBack)}</span>
              </div>
            </>
          )}
          {difference > 0 && (
            <Segmented<string>
              block
              value={payLater ? "later" : "now"}
              onChange={(value) => setPayLater(value === "later")}
              options={[
                { value: "now", label: t.exPayNow },
                { value: "later", label: t.exPayLater },
              ]}
            />
          )}
          {later && !isSplit && (
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>{t.exReceivedNow}</span>
              <InputNumber
                aria-label={t.exReceivedNow}
                min={0}
                max={difference}
                prefix={currency}
                value={receivedNow}
                onChange={(value) => setReceivedInput(value ?? 0)}
              />
            </div>
          )}
          {/* While paying later, "Split" stays available before any amount is typed. */}
          {(showMethod || later) && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">{difference > 0 ? t.exMethodPay : t.exMethodBack}</span>
              <Segmented<string>
                value={method}
                onChange={setMethod}
                options={[
                  ...SPLIT_METHODS.map((m) => ({ value: m, label: PAYMENT_LABELS[m] || m })),
                  { value: PaymentMethod.SPLIT, label: t.exSplit },
                ]}
              />
            </div>
          )}
          {isSplit && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              {SPLIT_METHODS.map((m) => (
                <div key={m} className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{PAYMENT_LABELS[m] || m}</span>
                  <InputNumber
                    aria-label={PAYMENT_LABELS[m] || m}
                    min={0}
                    prefix={currency}
                    value={splitAmounts[m] ?? null}
                    onChange={(value) => setSplitAmounts((prev) => ({ ...prev, [m]: value }))}
                  />
                </div>
              ))}
              <p className={`text-xs ${splitReady ? "text-muted-foreground" : "text-amber-600"}`}>
                {later && splitLeft >= 0
                  ? t.exSplitLater
                  : (splitLeft < 0 ? t.exSplitOver : t.exSplitLeft).replace("{amount}", money(Math.abs(splitLeft)))}
              </p>
            </div>
          )}
          {later && (
            <div className="flex justify-between font-medium text-amber-600">
              <span>{t.exAddedDue}</span>
              <span>{money(newDue)}</span>
            </div>
          )}
          {needsCustomer && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{t.exNeedCustomer}</p>
              <Input
                aria-label={t.exCustomerPhone}
                placeholder={t.exCustomerPhone}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
              <Input
                aria-label={t.exCustomerName}
                placeholder={t.exCustomerName}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
          )}
          <Button
            type="primary"
            size="large"
            block
            loading={saving}
            disabled={!hasReturn || !splitReady || !customerReady}
            onClick={confirm}
          >
            {t.exConfirm}
          </Button>
        </div>
      </Card>
    </div>
  );
}

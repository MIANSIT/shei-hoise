"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Alert, App, Button, Checkbox, Drawer, Grid, Input, InputNumber, Result, Segmented, Select, Spin } from "antd";
import { MinusOutlined, PlusOutlined, PrinterOutlined, ShoppingOutlined, SwapOutlined } from "@ant-design/icons";
import ReceiptPreviewModal from "@/app/components/admin/order/quick-sale/ReceiptPreviewModal";
import { STEADFAST_LIVE } from "@/lib/config/courierAvailability";
import { useBranches } from "@/lib/context/BranchContext";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useInvoiceData } from "@/lib/hook/useInvoiceData";
import { useTranslation } from "@/lib/hook/useTranslation";
import { getDeliveryCouriers } from "@/lib/queries/deliveryCouriers/getDeliveryCouriers";
import { createExchange, getExchangeSource, type ExchangeSource } from "@/lib/queries/orders/exchangeOrder";
import { getProductsWithVariants } from "@/lib/queries/products/getProductsWithVariants";
import { getStoreSettings } from "@/lib/queries/stores/getStoreSettings";
import { getStoreSubscription } from "@/lib/queries/subscription/getStoreSubscription";
import { supabase } from "@/lib/supabase";
import { DeliveryOption, PaymentMethod, ProductStatus } from "@/lib/types/enums";
import type { StoreOrder } from "@/lib/types/order";
import { roundMoney } from "@/lib/utils/exchange";
import type { ReceiptPdfSet } from "@/lib/utils/generateReceiptPdf";
import { getEffectivePrice } from "@/lib/utils/getEffectivePrice";
import { PAYMENT_LABELS } from "@/lib/utils/paymentLabels";
import { SPLIT_METHODS } from "@/lib/utils/paymentSplit";
import { hasFeature } from "@/lib/utils/planFeatures";
import { buildReceiptPdfSetForOrder } from "@/lib/utils/receiptFromOrder";

/** A product or variant that can be given as a replacement. */
interface Choice {
  key: string;
  productId: string;
  variantId: string | null;
  label: string;
  sku: string | null;
  image: string | null;
  price: number;
  stock: number;
}

interface ReturnPick {
  quantity: number;
  damaged: boolean;
}

interface Area {
  name: string;
  price: number;
  option: DeliveryOption;
}

interface ExchangeDrawerProps {
  /** The order to take a return from; null keeps the drawer closed. */
  orderNumber: string | null;
  onClose: () => void;
  /** Called once the exchange is saved, so the page behind can reload stock or orders. */
  onSaved?: () => void;
}

/** Return / exchange as a side panel over the page it was opened from. */
export function ExchangeDrawer({ orderNumber, onClose, onSaved }: ExchangeDrawerProps) {
  const t = useTranslation().admin;
  const screens = Grid.useBreakpoint();
  return (
    <Drawer
      open={!!orderNumber}
      onClose={onClose}
      size={screens.lg ? 980 : "100%"}
      destroyOnHidden
      title={
        <div>
          <p className="text-base font-semibold">{t.exTitle}</p>
          <p className="text-xs font-normal text-muted-foreground">#{orderNumber}</p>
        </div>
      }
      styles={{ body: { padding: 0 } }}
    >
      {orderNumber && <ExchangeForm key={orderNumber} orderNumber={orderNumber} onClose={onClose} onSaved={onSaved} />}
    </Drawer>
  );
}

function areaOption(name: string): DeliveryOption {
  const lower = name.toLowerCase();
  if (lower.includes("inside")) return DeliveryOption.INSIDE_DHAKA;
  if (lower.includes("outside")) return DeliveryOption.OUTSIDE_DHAKA;
  return DeliveryOption.OTHER;
}

interface ExchangeFormProps {
  orderNumber: string;
  onClose: () => void;
  onSaved?: () => void;
}

/** Take items back, give replacements (in the shop or by courier) and settle only the difference. */
function ExchangeForm({ orderNumber, onClose, onSaved }: ExchangeFormProps) {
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
  const [search, setSearch] = useState("");
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [method, setMethod] = useState<string>(PaymentMethod.CASH);
  const [splitAmounts, setSplitAmounts] = useState<Record<string, number | null>>({});
  const [discountInput, setDiscountInput] = useState(0);
  const [payChoice, setPayChoice] = useState<"now" | "cod" | "later">("now");
  const [receivedInput, setReceivedInput] = useState(0);

  const [send, setSend] = useState<"shop" | "courier">("shop");
  const [areas, setAreas] = useState<Area[]>([]);
  const [areaIndex, setAreaIndex] = useState(0);
  const [couriers, setCouriers] = useState<{ value: string; label: string }[]>([]);
  const [courier, setCourier] = useState<string | null>(null);
  const [chargeInput, setChargeInput] = useState<number | null>(null);
  const [feeBy, setFeeBy] = useState<"customer" | "shop">("customer");
  const [oldItem, setOldItem] = useState<"here" | "courier">("here");
  const [address, setAddress] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [saved, setSaved] = useState<{ number: string; total: number; due: number; offDue: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPdfSet | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [printing, setPrinting] = useState(false);

  // The counter the exchange happens at: the selected branch, else the order's own.
  const branchId = branchesOn ? workBranchId || source?.branchId || null : null;
  const money = (amount: number) => `${currency}${amount.toFixed(2)}`;

  useEffect(() => {
    if (!storeId) return;
    getExchangeSource(storeId, orderNumber).then((res) => {
      if ("error" in res) {
        setLoadError(res.error);
        return;
      }
      setSource(res.data);
      setCustomerName(res.data.customerName === "N/A" ? "" : res.data.customerName);
      setCustomerPhone(res.data.customerPhone === "N/A" ? "" : res.data.customerPhone);
      setAddress(res.data.address);
    });
  }, [storeId, orderNumber]);

  useEffect(() => {
    if (!storeId) return;
    Promise.all([getStoreSettings(storeId), getDeliveryCouriers(storeId), getStoreSubscription(storeId)])
      .then(([settings, list, subscription]) => {
        const fees = settings?.shipping_fees?.length
          ? settings.shipping_fees
          : [
              { name: "Inside Dhaka", price: 0 },
              { name: "Outside Dhaka", price: 0 },
            ];
        setAreas(fees.map((fee) => ({ name: fee.name, price: Number(fee.price) || 0, option: areaOption(fee.name) })));
        // The same couriers the order list offers, without in-shop pickup.
        const tracking = hasFeature(subscription, "courier_tracking");
        const options = list
          .filter((c) => c.type === "manual" || (c.type !== "shop" && tracking))
          .filter((c) => c.type !== "steadfast" || STEADFAST_LIVE)
          .map((c) => ({ value: c.type === "manual" ? c.name : c.type, label: c.name }));
        setCouriers(options);
        setCourier(options[0]?.value ?? null);
      })
      .catch((error) => console.error("Failed to load delivery options:", error));
  }, [storeId]);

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
          res.data
            .filter((product) => !withOptions.has(product.id))
            .flatMap((product): Choice[] => {
              const image =
                (product.product_images.find((i) => i.is_primary) ?? product.product_images[0])?.image_url ?? null;
              const variants = product.product_variants.filter((v) => v.is_active);
              if (variants.length === 0) {
                return [
                  {
                    key: product.id,
                    productId: product.id,
                    variantId: null,
                    label: product.name,
                    sku: product.sku,
                    image,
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
                sku: variant.sku,
                image: variant.product_images[0]?.image_url ?? image,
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
  const term = search.trim().toLowerCase();
  const found = swapFor
    ? choices.filter((c) => c.productId === swapFor)
    : term
      ? choices.filter((c) => c.label.toLowerCase().includes(term) || c.sku?.toLowerCase() === term).slice(0, 8)
      : [];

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
  // A return only has nothing to send.
  const byCourier = send === "courier" && added.length > 0;
  const area = areas[areaIndex];
  const charge = chargeInput ?? area?.price ?? 0;
  const fee = byCourier && feeBy === "customer" ? charge : 0;
  const difference = roundMoney(newValue - discount - returnedValue + fee);
  // A courier delivery is paid now or on delivery; a shop sale now or as a due.
  const pay = byCourier ? (payChoice === "cod" ? "cod" : "now") : payChoice === "later" ? "later" : "now";
  const cod = difference > 0 && pay === "cod";
  const later = difference > 0 && pay === "later";
  // Money owed to the customer comes off their due on this order first.
  const offDue = difference < 0 ? roundMoney(Math.min(source?.orderDue ?? 0, -difference)) : 0;
  const givenBack = difference < 0 ? roundMoney(-difference - offDue) : 0;
  // What changes hands now, when it is a fixed amount.
  const fixedAmount = difference > 0 ? (cod ? 0 : difference) : givenBack;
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
  const deliveryReady =
    !byCourier ||
    (!!courier && !!area && customerName.trim() !== "" && customerPhone.trim() !== "" && address.trim() !== "");
  const hasReturn = Object.values(returns).some((r) => r.quantity > 0);

  const setPick = (itemId: string, change: Partial<ReturnPick>) =>
    setReturns((prev) => {
      const current = prev[itemId] ?? { quantity: 0, damaged: false };
      return { ...prev, [itemId]: { ...current, ...change } };
    });

  const addItem = (choice: Choice) => {
    setAdded((prev) =>
      prev.some((i) => i.key === choice.key)
        ? prev.map((i) => (i.key === choice.key ? { ...i, quantity: Math.min(choice.stock, i.quantity + 1) } : i))
        : [...prev, { key: choice.key, quantity: 1 }],
    );
    setSearch("");
    setSwapFor(null);
  };

  // A barcode scanner types the code and presses Enter.
  const addScanned = () => {
    const match = choices.find((c) => c.sku?.toLowerCase() === term && c.stock > 0);
    if (match) addItem(match);
  };

  const amount = money(Math.abs(difference));
  const buttonLabel = (() => {
    if (!hasReturn) return t.exPickFirst;
    if (cod) return t.exBtnCod.replace("{amount}", amount);
    if (later) return t.exBtnDue.replace("{amount}", money(newDue));
    if (difference > 0) return (byCourier ? t.exBtnCollectSend : t.exBtnCollect).replace("{amount}", amount);
    if (givenBack > 0) {
      return (byCourier ? t.exBtnGiveBackSend : t.exBtnGiveBack).replace("{amount}", money(givenBack));
    }
    if (offDue > 0) return t.exBtnOffDue.replace("{amount}", money(offDue));
    return byCourier ? t.exBtnSend : t.exBtnFinish;
  })();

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
      ...(byCourier && courier && area
        ? {
            delivery: {
              courier,
              deliveryOption: area.option,
              charge: fee,
              name: customerName,
              phone: customerPhone,
              address,
              oldWithCourier: oldItem === "courier",
              cashOnDelivery: cod,
            },
          }
        : {}),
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
      setSaved({ number: result.orderNumber, total: result.total, due: result.due, offDue: result.offDue });
      onSaved?.();
    } else notification.error({ title: t.exFailed, description: result.error });
  };

  const printReceipt = async () => {
    if (!storeData || !saved) return;
    setPrinting(true);
    try {
      const { data, error } = await supabase
        .from("orders")
        .select("*, order_items (*)")
        .eq("store_id", storeData.id)
        .eq("order_number", saved.number)
        .single();
      if (error) throw new Error(error.message);
      setReceipt(
        await buildReceiptPdfSetForOrder(
          data as StoreOrder,
          storeData,
          // What was received now, so the receipt shows the right due.
          saved.due > 0 ? roundMoney(saved.total - saved.due) : 0,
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

  if (loadError) {
    return (
      <div className="p-4">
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

  if (saved) {
    return (
      <>
        <Result
          status="success"
          title={t.exDone.replace("{n}", saved.number)}
          subTitle={[
            saved.due > 0 ? t.exDoneDue.replace("{amount}", money(saved.due)) : "",
            saved.offDue > 0 ? t.exDoneOffDue.replace("{amount}", money(saved.offDue)) : "",
            saved.offDue > 0 && -saved.total > saved.offDue
              ? t.exDoneGiveBack.replace("{amount}", money(roundMoney(-saved.total - saved.offDue)))
              : "",
            cod ? t.exCodNote.replace("{amount}", money(saved.total)) : "",
            byCourier ? t.exDoneSend : t.exDoneBody,
          ]
            .filter(Boolean)
            .join(" ")}
          extra={[
            <Button key="print" type="primary" icon={<PrinterOutlined />} loading={printing} onClick={printReceipt}>
              {t.exPrint}
            </Button>,
            <Button key="close" onClick={onClose}>
              {t.exClose}
            </Button>,
          ]}
        />
        <ReceiptPreviewModal
          open={receiptOpen}
          pdfBlob={receipt?.combined ?? null}
          customerCopyBlob={receipt?.customerCopy ?? null}
          shopCopyBlob={receipt?.shopCopy ?? null}
          fileName={`${saved.number}.pdf`}
          onClose={() => setReceiptOpen(false)}
        />
      </>
    );
  }

  const stepper = (label: string, value: number, min: number, max: number, onChange: (next: number) => void) => (
    <div className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card">
      <Button
        type="text"
        aria-label={`${t.exLess}: ${label}`}
        icon={<MinusOutlined />}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      />
      <span className="min-w-6 text-center font-semibold">{value}</span>
      <Button
        type="text"
        aria-label={`${t.exMore}: ${label}`}
        icon={<PlusOutlined />}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      />
    </div>
  );

  const picture = (image: string | null | undefined) => (
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
      {image ? <Image src={image} alt="" fill sizes="44px" className="object-cover" /> : <ShoppingOutlined />}
    </div>
  );

  const itemClass = (active: boolean) =>
    `flex items-center gap-3 rounded-xl border p-2.5 ${active ? "border-blue-500 bg-blue-500/10" : "border-border"}`;

  const section = (step: number, title: string, hint: string, children: ReactNode) => (
    <section className="space-y-2 rounded-xl border border-border bg-card p-3">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs text-white">
          {step}
        </span>
        {title}
        {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
      </h3>
      {children}
    </section>
  );

  const field = (label: string, children: ReactNode) => (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );

  const row = (label: string, value: ReactNode) => (
    <div className="flex items-center justify-between gap-2 text-muted-foreground">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );

  const totalTitle =
    difference > 0 ? t.exPays : offDue > 0 ? t.exOwedBack : difference < 0 ? t.exGiveBack : t.exEven;

  return (
    <div className="h-full overflow-y-auto lg:grid lg:grid-cols-[1fr_340px] lg:overflow-hidden">
      <div className="space-y-3 p-3 lg:overflow-y-auto">
        <p className="text-sm text-muted-foreground">
          {source.customerName} {source.customerPhone !== "N/A" ? source.customerPhone : ""}
        </p>
        {source.orderDue > 0 && (
          <Alert type="warning" showIcon title={t.exOwes.replace("{amount}", money(source.orderDue))} />
        )}

        {section(
          1,
          t.exStepBack,
          "",
          source.lines.map((line) => {
            const left = line.soldQuantity - line.returnedQuantity;
            const pick = returns[line.itemId];
            const quantity = pick?.quantity ?? 0;
            const label = line.variantName ? `${line.name} (${line.variantName})` : line.name;
            const own = choices.filter((c) => c.productId === line.productId);
            return (
              <div key={line.itemId} className={itemClass(quantity > 0)}>
                {picture(own[0]?.image)}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.exSold.replace("{sold}", String(line.soldQuantity))}
                    {" · "}
                    {line.isGift ? t.exFree : t.exEach.replace("{price}", money(line.unitCredit))}
                    {line.returnedQuantity > 0 ? ` · ${t.exAlready.replace("{n}", String(line.returnedQuantity))}` : ""}
                  </p>
                  {quantity > 0 && (
                    <div className="mt-1 space-y-1">
                      {own.length > 1 && (
                        <Button
                          type="link"
                          size="small"
                          className="!h-auto !p-0"
                          icon={<SwapOutlined />}
                          onClick={() => setSwapFor(line.productId)}
                        >
                          {t.exSwap}
                        </Button>
                      )}
                      <div>
                        <Checkbox
                          checked={pick.damaged}
                          onChange={(e) => setPick(line.itemId, { damaged: e.target.checked })}
                        >
                          <span className="text-xs">{t.exDamaged}</span>
                        </Checkbox>
                      </div>
                    </div>
                  )}
                </div>
                {stepper(label, quantity, 0, left, (next) => setPick(line.itemId, { quantity: next }))}
              </div>
            );
          }),
        )}

        {section(
          2,
          t.exStepNew,
          t.exNewHint,
          <>
            <Input
              size="large"
              allowClear
              aria-label={t.exSearch}
              placeholder={t.exSearch}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSwapFor(null);
              }}
              onPressEnter={addScanned}
            />
            {found.map((c) => (
              <div key={c.key} className={itemClass(false)}>
                {picture(c.image)}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{c.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {money(c.price)} · {t.exInStock.replace("{n}", String(c.stock))}
                  </p>
                </div>
                <Button disabled={c.stock < 1} onClick={() => addItem(c)}>
                  {t.exAdd}
                </Button>
              </div>
            ))}
            {swapFor && (
              <Button type="link" size="small" className="!p-0" onClick={() => setSwapFor(null)}>
                {t.exCloseChoices}
              </Button>
            )}
            {term && !swapFor && found.length === 0 && (
              <p className="text-xs text-muted-foreground">{t.exNoProduct}</p>
            )}
            {added.map((item) => {
              const choice = choiceByKey.get(item.key);
              if (!choice) return null;
              return (
                <div key={item.key} className={itemClass(true)}>
                  {picture(choice.image)}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{choice.label}</p>
                    <p className="text-xs text-muted-foreground">{t.exEach.replace("{price}", money(choice.price))}</p>
                  </div>
                  {stepper(choice.label, item.quantity, 0, choice.stock, (next) =>
                    setAdded((prev) =>
                      next < 1
                        ? prev.filter((i) => i.key !== item.key)
                        : prev.map((i) => (i.key === item.key ? { ...i, quantity: next } : i)),
                    ),
                  )}
                </div>
              );
            })}
          </>,
        )}

        {added.length > 0 &&
          section(
            3,
            t.exDelivery,
            "",
            <div className="space-y-3">
              <Segmented<"shop" | "courier">
                block
                value={send}
                onChange={setSend}
                options={[
                  { value: "shop", label: t.exHandOver },
                  { value: "courier", label: t.exByCourier },
                ]}
              />
              {byCourier && couriers.length === 0 && (
                <Link href="/dashboard/courier/manage" className="text-sm text-blue-600">
                  {t.exNoCourier}
                </Link>
              )}
              {byCourier && (
                <>
                  {field(
                    t.exArea,
                    <div className="flex flex-wrap gap-2">
                      {areas.map((a, index) => (
                        <Button
                          key={a.name}
                          shape="round"
                          type={index === areaIndex ? "primary" : "default"}
                          aria-pressed={index === areaIndex}
                          onClick={() => {
                            setAreaIndex(index);
                            setChargeInput(null);
                          }}
                        >
                          {a.name} · {money(a.price)}
                        </Button>
                      ))}
                    </div>,
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {field(
                      t.exCourier,
                      <Select
                        className="w-full"
                        aria-label={t.exCourier}
                        value={courier}
                        options={couriers}
                        onChange={setCourier}
                      />,
                    )}
                    {field(
                      t.exDeliveryCharge,
                      <InputNumber
                        className="!w-full"
                        aria-label={t.exDeliveryCharge}
                        min={0}
                        prefix={currency}
                        value={charge}
                        onChange={(value) => setChargeInput(value ?? 0)}
                      />,
                    )}
                  </div>
                  {field(
                    t.exWhoPays,
                    <Segmented<"customer" | "shop">
                      block
                      value={feeBy}
                      onChange={setFeeBy}
                      options={[
                        { value: "customer", label: t.exFeeCustomer },
                        { value: "shop", label: t.exFeeShop },
                      ]}
                    />,
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {field(
                      t.exCustomerName,
                      <Input
                        aria-label={t.exCustomerName}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />,
                    )}
                    {field(
                      t.exCustomerPhone,
                      <Input
                        aria-label={t.exCustomerPhone}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                      />,
                    )}
                  </div>
                  {field(
                    t.exAddress,
                    <Input.TextArea
                      autoSize
                      aria-label={t.exAddress}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />,
                  )}
                  {field(
                    t.exOldItem,
                    <Segmented<"here" | "courier">
                      block
                      value={oldItem}
                      onChange={setOldItem}
                      options={[
                        { value: "here", label: t.exOldHere },
                        { value: "courier", label: t.exOldCourier },
                      ]}
                    />,
                  )}
                  {oldItem === "courier" && <Alert type="warning" title={t.exOldCourierNote} />}
                </>
              )}
            </div>,
          )}
      </div>

      <div className="contents lg:flex lg:min-h-0 lg:flex-col lg:border-l lg:border-border">
        <div className="mx-3 mb-3 space-y-3 rounded-xl border border-border bg-card p-3 text-sm lg:m-0 lg:flex-1 lg:overflow-y-auto lg:rounded-none lg:border-0">
          {row(t.exNewValue, money(newValue))}
          {added.length > 0 &&
            can("pos.discount") &&
            row(
              t.exDiscount,
              <InputNumber
                aria-label={t.exDiscount}
                min={0}
                max={newValue}
                prefix={currency}
                value={discount}
                onChange={(value) => setDiscountInput(value ?? 0)}
              />,
            )}
          {row(t.exReturnedValue, `−${money(returnedValue)}`)}
          {byCourier && row(t.exDeliveryCharge, fee > 0 ? money(fee) : t.exFreeDelivery)}
          <div className="flex items-baseline justify-between gap-2 border-t border-dashed border-border pt-3 text-foreground">
            <span>{totalTitle}</span>
            <strong className="text-2xl">{amount}</strong>
          </div>
          {offDue > 0 && (
            <>
              {row(t.exOffDue, money(offDue))}
              {row(t.exCashBack, money(givenBack))}
            </>
          )}
          {difference > 0 && (
            <Segmented<"now" | "cod" | "later">
              block
              value={pay}
              onChange={setPayChoice}
              options={[
                { value: "now", label: t.exPayNow },
                byCourier ? { value: "cod", label: t.exCod } : { value: "later", label: t.exPayLater },
              ]}
            />
          )}
          {later &&
            !isSplit &&
            row(
              t.exReceivedNow,
              <InputNumber
                aria-label={t.exReceivedNow}
                min={0}
                max={difference}
                prefix={currency}
                value={receivedNow}
                onChange={(value) => setReceivedInput(value ?? 0)}
              />,
            )}
          {/* While paying later, "Split" stays available before any amount is typed. */}
          {(fixedAmount > 0 || later) &&
            field(
              difference > 0 ? t.exMethodPay : t.exMethodBack,
              <div className="flex flex-wrap gap-2">
                {[...SPLIT_METHODS, PaymentMethod.SPLIT].map((m) => (
                  <Button
                    key={m}
                    shape="round"
                    type={method === m ? "primary" : "default"}
                    aria-pressed={method === m}
                    onClick={() => setMethod(m)}
                  >
                    {m === PaymentMethod.SPLIT ? t.exSplit : PAYMENT_LABELS[m] || m}
                  </Button>
                ))}
              </div>,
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
          {later && <div className="font-medium text-amber-600">{row(t.exAddedDue, money(newDue))}</div>}
          {cod && <Alert type="warning" title={t.exCodNote.replace("{amount}", amount)} />}
          {givenBack > 0 && byCourier && oldItem === "courier" && <Alert type="warning" title={t.exRefundEarly} />}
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
        </div>

        <div className="sticky bottom-0 border-t border-border bg-card p-3 lg:static">
          <div className="mb-2 flex justify-between text-sm">
            <span className="text-muted-foreground">{totalTitle}</span>
            <strong className="text-foreground">{amount}</strong>
          </div>
          <Button
            type="primary"
            size="large"
            block
            loading={saving}
            disabled={!hasReturn || !splitReady || !customerReady || !deliveryReady}
            onClick={confirm}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

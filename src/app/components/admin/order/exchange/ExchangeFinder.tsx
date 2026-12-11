"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Drawer, Empty, Grid, Input, Spin } from "antd";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useTranslation } from "@/lib/hook/useTranslation";
import { findExchangeOrders, type ExchangeCandidate } from "@/lib/queries/orders/exchangeOrder";

interface ExchangeFinderProps {
  open: boolean;
  /** Stores with branches: only this branch's sales are listed. */
  branchId?: string | null;
  onClose: () => void;
  onSelect: (orderNumber: string) => void;
}

/** Picks the sale a return starts from, for screens that have no order list (Quick Sale). */
export function ExchangeFinder({ open, branchId, onClose, onSelect }: ExchangeFinderProps) {
  const t = useTranslation().admin;
  const screens = Grid.useBreakpoint();
  return (
    <Drawer open={open} onClose={onClose} size={screens.sm ? 460 : "100%"} destroyOnHidden title={t.exFind}>
      <FinderList branchId={branchId} onSelect={onSelect} />
    </Drawer>
  );
}

function FinderList({ branchId, onSelect }: Pick<ExchangeFinderProps, "branchId" | "onSelect">) {
  const t = useTranslation().admin;
  const { storeId } = useCurrentUser();
  const { icon } = useUserCurrencyIcon();
  const currency = typeof icon === "string" ? icon : "৳";
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ orders: ExchangeCandidate[]; error?: string } | null>(null);

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    // Waits for the typing to pause.
    const timer = setTimeout(() => {
      findExchangeOrders(storeId, search, branchId)
        .then((res) => {
          if (cancelled) return;
          setResult("error" in res ? { orders: [], error: res.error } : { orders: res.data });
        })
        .catch((error: unknown) => {
          if (!cancelled) setResult({ orders: [], error: error instanceof Error ? error.message : t.exFailed });
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [storeId, search, branchId, t.exFailed]);

  return (
    <div className="space-y-3">
      <Input
        autoFocus
        size="large"
        allowClear
        aria-label={t.exFindPlaceholder}
        placeholder={t.exFindPlaceholder}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!search && <p className="text-xs text-muted-foreground">{t.exRecent}</p>}
      {result?.error && <Alert type="warning" showIcon title={result.error} />}
      {!result ? (
        <div className="flex justify-center p-6">
          <Spin />
        </div>
      ) : result.orders.length === 0 && !result.error ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.exNoOrders} />
      ) : (
        result.orders.map((order) => (
          <div key={order.orderNumber} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                #{order.orderNumber}
              </p>
              <p className="text-xs text-muted-foreground">
                {[order.customerName, order.phone].filter((v) => v && v !== "N/A").join(" · ")}
              </p>
              <p className="text-xs text-muted-foreground">
                {order.date} · {currency}
                {order.total.toFixed(2)}
              </p>
            </div>
            <Button onClick={() => onSelect(order.orderNumber)}>{t.exSelect}</Button>
          </div>
        ))
      )}
    </div>
  );
}

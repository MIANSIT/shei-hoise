"use client";

import { useEffect, useState } from "react";
import { getOrderBranchOptions } from "@/lib/queries/orders/orderBranch";
import { useTranslation } from "@/lib/hook/useTranslation";

interface OrderTransferItemsProps {
  orderId: string;
}

/** For an order flagged "Needs transfer": the items its branch has no free stock left for. */
export function OrderTransferItems({ orderId }: OrderTransferItemsProps) {
  const t = useTranslation();
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    getOrderBranchOptions(orderId)
      .then((info) => {
        if (cancelled || !info.ok) return;
        setItems(info.options.find((o) => o.isCurrent)?.missing ?? []);
      })
      .catch(() => {
        /* the tag alone is still shown */
      });
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (items.length === 0) return null;
  return (
    <div className="basis-full text-xs text-red-600 dark:text-red-400">
      {t.branches.checkStockFor}: {items.join(", ")}
    </div>
  );
}

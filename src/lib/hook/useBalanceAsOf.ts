"use client";

import { useEffect, useState } from "react";
import type { AccrualStatementsData } from "@/lib/hook/useAccrualStatements";
import { getBalanceOnDate } from "@/lib/queries/financial/balanceHistory";
import { estimateBalanceOnDate } from "@/lib/queries/financial/estimateBalance";
import { getMonthCloses } from "@/lib/queries/financial/monthClose";

/** The part of the statements that describes one moment: what the business owns and owes. */
export type BalanceFigures = Pick<AccrualStatementsData, "balance" | "vendorDue" | "cash">;

/** Where a past balance came from: a closed month, that day's saved copy, or worked out from records. */
export type BalanceSource = "closed" | "saved" | "records" | "estimate";

interface PastBalance {
  figures: BalanceFigures;
  source: BalanceSource;
}

interface UseBalanceAsOfArgs {
  storeId: string;
  /** Stores with branches: one branch. Null = the whole store. */
  branchId: string | null;
  /** YYYY-MM-DD of a past day; null = today, which needs nothing loaded. */
  date: string | null;
  isOwner: boolean;
  withBranches: boolean;
}

/**
 * The balance for a past day, taken the same way the Balance Sheet page takes it: the closed month ending
 * that day, else the copy saved that day, else worked out from dated records.
 * @returns the balance with its source (null for today, while loading, or when it cannot be worked out)
 */
export function useBalanceAsOf({ storeId, branchId, date, isOwner, withBranches }: UseBalanceAsOfArgs): {
  past: PastBalance | null;
  loading: boolean;
} {
  const key = date ? `${storeId}:${branchId ?? "all"}:${date}` : null;
  // Kept with the request it answers, so one day's figures never show under another day's label.
  const [result, setResult] = useState<{ key: string; past: PastBalance | null } | null>(null);

  useEffect(() => {
    if (!key || !date || !storeId) return;
    let cancelled = false;

    const load = async (): Promise<PastBalance | null> => {
      const closes = await getMonthCloses(storeId, branchId);
      const close = closes.success ? closes.closes.find((c) => c.periodEnd === date) : undefined;
      if (close) {
        const { balance, vendorDue, cash } = close.snapshot;
        return { figures: { balance, vendorDue, cash }, source: "closed" };
      }
      const saved = await getBalanceOnDate(storeId, branchId, date);
      if (saved.success && saved.found) {
        const { balance, vendorDue, cash } = saved.found;
        return { figures: { balance, vendorDue, cash }, source: "saved" };
      }
      const estimate = await estimateBalanceOnDate(storeId, branchId, date, isOwner, withBranches);
      if (!estimate) return null;
      const { balance, vendorDue, cash } = estimate;
      return { figures: { balance, vendorDue, cash }, source: estimate.fromHistory ? "records" : "estimate" };
    };

    load()
      .catch((err) => {
        console.error("Past balance failed:", err);
        return null;
      })
      .then((past) => {
        if (!cancelled) setResult({ key, past });
      });
    return () => {
      cancelled = true;
    };
  }, [key, storeId, branchId, date, isOwner, withBranches]);

  const current = key && result?.key === key ? result : null;
  return { past: current?.past ?? null, loading: !!key && !current };
}

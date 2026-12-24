"use client";

import { Empty, Popconfirm } from "antd";
import { Crown, Pencil, Plus, RefreshCw, Sparkles, Trash2, Users } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import type { MembershipPlan } from "@/lib/queries/membership/membershipTypes";
import type { CategoryOption } from "./LevelFormModal";
import { levelColor } from "./levelColors";

interface LevelsTabProps {
  plans: readonly MembershipPlan[];
  categories: readonly CategoryOption[];
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onNew: () => void;
  onEdit: (plan: MembershipPlan) => void;
  onDelete: (plan: MembershipPlan) => Promise<void>;
  /** Gives memberships to customers who already shopped enough for an automatic level. */
  onCheckAuto: () => Promise<void>;
  checkingAuto: boolean;
}

export default function LevelsTab({
  plans,
  categories,
  canAdd,
  canEdit,
  canDelete,
  onNew,
  onEdit,
  onDelete,
  onCheckAuto,
  checkingAuto,
}: LevelsTabProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const { icon: currencyIconRaw } = useUserCurrencyIcon();
  const symbol = typeof currencyIconRaw === "string" ? currencyIconRaw : "৳";
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const coverage = (categoryIds: readonly string[]) =>
    categoryIds.length === 0
      ? t.admin.mbAllProducts
      : categoryIds.map((id) => categoryName.get(id) ?? "—").join(", ");

  return (
    <div className="space-y-4">
      {canAdd && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNew}
            className="inline-flex items-center gap-1.5 rounded-xl h-9 px-3.5 bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
          >
            <Plus size={15} aria-hidden="true" />
            {t.admin.mbNewLevel}
          </button>
          {plans.some((p) => p.minSpend !== null) && (
            <button
              type="button"
              onClick={onCheckAuto}
              disabled={checkingAuto}
              className="inline-flex items-center gap-1.5 rounded-xl h-9 px-3.5 border border-border bg-card text-sm font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-60"
            >
              <RefreshCw size={14} className={checkingAuto ? "animate-spin" : ""} aria-hidden="true" />
              {t.admin.mbCheckNow}
            </button>
          )}
        </div>
      )}

      {plans.length === 0 ? (
        <Empty description={t.admin.mbEmptyLevelsTitle}>
          <p className="text-xs text-muted-foreground m-0">{t.admin.mbEmptyLevelsSub}</p>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {plans.map((plan, index) => {
            const color = levelColor(index);
            const topDiscount = plan.benefits.reduce((max, b) => Math.max(max, b.discountPercent), 0);
            return (
              <div
                key={plan.id}
                className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md ${
                  plan.isActive ? "" : "opacity-70"
                }`}
              >
                <div className={`h-1.5 ${color.solid}`} aria-hidden="true" />
                <div className="flex flex-1 flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${color.pill}`}>
                        <Crown size={20} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="m-0 truncate text-lg font-bold leading-tight text-foreground">{plan.name}</h3>
                        <p className="m-0 mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Users size={12} aria-hidden="true" />
                          {t.admin.mbMembersCount.replace("{n}", n(plan.memberCount))}
                        </p>
                      </div>
                    </div>
                    {plan.isActive ? (
                      topDiscount > 0 && (
                        <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold tabular-nums ${color.pill}`}>
                          {n(topDiscount)}%
                        </span>
                      )
                    ) : (
                      <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                        {t.admin.mbInactive}
                      </span>
                    )}
                  </div>

                  {plan.minSpend !== null && (
                    <p className="m-0 flex items-start gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                      <Sparkles size={14} className="mt-px shrink-0" aria-hidden="true" />
                      {t.admin.mbAutoLine.replace("{amount}", `${symbol}${n(Math.round(plan.minSpend).toLocaleString())}`)}
                    </p>
                  )}

                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {plan.benefits.map((benefit, benefitIndex) => (
                      <li
                        key={benefitIndex}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="wrap-break-word text-sm font-medium text-foreground">{benefit.label}</div>
                          <div className="wrap-break-word text-xs text-muted-foreground">{coverage(benefit.categoryIds)}</div>
                        </div>
                        <span className={`shrink-0 rounded-lg px-2 py-1 text-sm font-bold tabular-nums ${color.pill}`}>
                          {n(benefit.discountPercent)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {(canEdit || canDelete) && (
                  <div className="flex items-center justify-end gap-1 border-t border-border bg-muted/30 px-3 py-2">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onEdit(plan)}
                        aria-label={t.admin.mbEdit}
                        title={t.admin.mbEdit}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                    )}
                    {canDelete && (
                      <Popconfirm
                        title={t.admin.mbDeleteLevelConfirm}
                        okText={t.admin.mbDelete}
                        cancelText={t.admin.mbCancel}
                        okButtonProps={{ danger: true }}
                        onConfirm={() => onDelete(plan)}
                      >
                        <button
                          type="button"
                          aria-label={t.admin.mbDelete}
                          title={t.admin.mbDelete}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-rose-600"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </Popconfirm>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import { useMemo } from "react";
import { CalendarPlus, CircleCheck, CircleSlash, Users } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { todayInDhaka } from "@/lib/queries/membership/membershipTypes";
import type { Member, MembershipPlan } from "@/lib/queries/membership/membershipTypes";
import { levelColor } from "./levelColors";

interface MembershipStatsProps {
  members: readonly Member[];
  plans: readonly MembershipPlan[];
}

/** The numbers an owner wants first: how many members, how many are active, who joined this month, and how they split across levels. */
export default function MembershipStats({ members, plans }: MembershipStatsProps) {
  const t = useTranslation();
  const n = useLocalNum();

  const { active, expired, joinedThisMonth, byLevel } = useMemo(() => {
    const month = todayInDhaka().slice(0, 7);
    const counts = new Map<string, number>();
    let activeCount = 0;
    let joined = 0;
    for (const m of members) {
      if (m.status === "active") activeCount += 1;
      if (m.startsOn.startsWith(month)) joined += 1;
      counts.set(m.planId, (counts.get(m.planId) ?? 0) + 1);
    }
    return {
      active: activeCount,
      expired: members.length - activeCount,
      joinedThisMonth: joined,
      byLevel: plans.map((plan, index) => ({ plan, index, count: counts.get(plan.id) ?? 0 })),
    };
  }, [members, plans]);

  const cards = [
    { label: t.admin.mbStatTotal, value: members.length, icon: Users, tone: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300" },
    { label: t.admin.mbStatusActive, value: active, icon: CircleCheck, tone: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300" },
    { label: t.admin.mbStatNewMonth, value: joinedThisMonth, icon: CalendarPlus, tone: "bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300" },
    { label: t.admin.mbStatusExpired, value: expired, icon: CircleSlash, tone: "bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300" },
  ];

  const withMembers = byLevel.filter((row) => row.count > 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
              <Icon size={18} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="m-0 truncate text-xs font-medium text-muted-foreground">{label}</p>
              <p className="m-0 text-2xl font-bold leading-tight tabular-nums text-foreground">{n(value)}</p>
            </div>
          </div>
        ))}
      </div>

      {members.length > 0 && withMembers.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <p className="m-0 mb-3 text-sm font-semibold text-foreground">{t.admin.mbByLevel}</p>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={t.admin.mbByLevel}>
            {withMembers.map(({ plan, index, count }) => (
              <div
                key={plan.id}
                className={levelColor(index).solid}
                style={{ width: `${(count / members.length) * 100}%` }}
                title={`${plan.name}: ${n(count)}`}
              />
            ))}
          </div>
          <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
            {byLevel.map(({ plan, index, count }) => (
              <li key={plan.id} className="flex items-center gap-2 text-sm">
                <span className={`h-2.5 w-2.5 rounded-full ${levelColor(index).solid}`} aria-hidden="true" />
                <span className="text-foreground">{plan.name}</span>
                <span className="font-semibold tabular-nums text-foreground">{n(count)}</span>
                {members.length > 0 && (
                  <span className="text-xs text-muted-foreground">({n(Math.round((count / members.length) * 100))}%)</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

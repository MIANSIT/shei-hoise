"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BadgePercent, BarChart3, Crown, Layers, MapPin, Orbit, Sparkles, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { getUnseenUpdates, markUpdatesSeen, type PendingUpdate } from "@/lib/queries/whatsNew/updates";
import type { WhatsNewId } from "@/lib/whatsNew/updates";
import { useTranslation } from "@/lib/hook/useTranslation";

type Words = ReturnType<typeof useTranslation>["whatsNew"];

interface NoteCopy {
  title: string;
  body: string;
  steps: string[];
  where: string;
  icon: ReactNode;
  chip: string;
}

/** The words and picture for each note id. The ids and rules (plan, date, link) are in lib/whatsNew/updates.ts. */
function copyFor(id: WhatsNewId, w: Words): NoteCopy {
  switch (id) {
    case "onlinePayment":
      return {
        title: w.onlinePayment.title,
        body: w.onlinePayment.body,
        steps: [w.onlinePayment.step1, w.onlinePayment.step2, w.onlinePayment.step3, w.onlinePayment.step4],
        where: w.onlinePayment.where,
        icon: <Wallet className="h-6 w-6" />,
        chip: "bg-pink-100 text-pink-700",
      };
    case "googleTag":
      return {
        title: w.googleTag.title,
        body: w.googleTag.body,
        steps: [w.googleTag.step1, w.googleTag.step2, w.googleTag.step3],
        where: w.googleTag.where,
        icon: <BarChart3 className="h-6 w-6" />,
        chip: "bg-amber-100 text-amber-700",
      };
    case "bulkDiscount":
      return {
        title: w.bulkDiscount.title,
        body: w.bulkDiscount.body,
        steps: [w.bulkDiscount.step1, w.bulkDiscount.step2, w.bulkDiscount.step3],
        where: w.bulkDiscount.where,
        icon: <BadgePercent className="h-6 w-6" />,
        chip: "bg-emerald-100 text-emerald-700",
      };
    case "membershipNumber":
      return {
        title: w.membershipNumber.title,
        body: w.membershipNumber.body,
        steps: [w.membershipNumber.step1, w.membershipNumber.step2, w.membershipNumber.step3],
        where: w.membershipNumber.where,
        icon: <Crown className="h-6 w-6" />,
        chip: "bg-violet-100 text-violet-700",
      };
    case "homeRing":
      return {
        title: w.homeRing.title,
        body: w.homeRing.body,
        steps: [w.homeRing.step1, w.homeRing.step2, w.homeRing.step3],
        where: w.homeRing.where,
        icon: <Orbit className="h-6 w-6" />,
        chip: "bg-sky-100 text-sky-700",
      };
    case "togetherSets":
      return {
        title: w.togetherSets.title,
        body: w.togetherSets.body,
        steps: [w.togetherSets.step1, w.togetherSets.step2, w.togetherSets.step3],
        where: w.togetherSets.where,
        icon: <Layers className="h-6 w-6" />,
        chip: "bg-rose-100 text-rose-700",
      };
  }
}

/**
 * A one-time "What's new" window for store owners. Whatever way it is closed counts as seen, and the
 * seen mark is kept on the server per owner, so it does not come back on reload or on another device.
 */
export function WhatsNewDialog() {
  const t = useTranslation();
  const router = useRouter();
  const [pending, setPending] = useState<PendingUpdate[]>([]);
  const [open, setOpen] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    getUnseenUpdates()
      .then((list) => {
        if (list.length === 0) return;
        setPending(list);
        setOpen(true);
      })
      .catch(() => {});
  }, []);

  const finish = (href?: string) => {
    setOpen(false);
    markUpdatesSeen(pending.map((update) => update.id)).catch(() => {});
    if (!href) return;
    const [path, hash] = href.split("#");
    // Already on that page: set the hash directly, so the page hears it and opens the right tab.
    if (hash && window.location.pathname === path) window.location.hash = hash;
    else router.push(href);
  };

  if (pending.length === 0) return null;
  const w = t.whatsNew;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && finish()}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <div className="bg-linear-to-br from-primary/15 via-primary/5 to-transparent px-6 pb-4 pt-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            {w.badge}
          </span>
          <DialogTitle className="mt-3 text-2xl font-bold">{w.heading}</DialogTitle>
          <DialogDescription className="mt-1">{w.subheading}</DialogDescription>
        </div>

        <div className="space-y-4 px-6 py-4">
          {pending.map((update) => {
            const copy = copyFor(update.id, w);
            return (
              <article key={update.id} className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${copy.chip}`}>{copy.icon}</span>
                  <div>
                    <h3 className="font-bold leading-snug">{copy.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{copy.body}</p>
                  </div>
                </div>

                <ol className="space-y-2">
                  {copy.steps.map((step, index) => (
                    <li key={step} className="flex items-start gap-2.5 text-sm">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                        {index + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>

                <div className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <p>
                    <span className="font-semibold">{w.whereLabel}: </span>
                    {copy.where}
                  </p>
                </div>

                {pending.length > 1 && (
                  <Button size="sm" variant="outline" onClick={() => finish(update.href)}>
                    {w.open}
                  </Button>
                )}
              </article>
            );
          })}
        </div>

        <DialogFooter className="flex flex-col gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => finish()}>
            {w.gotIt}
          </Button>
          {pending.length === 1 && <Button onClick={() => finish(pending[0].href)}>{w.open}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

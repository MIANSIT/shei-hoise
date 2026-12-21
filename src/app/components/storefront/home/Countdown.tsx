"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

interface CountdownProps {
  /** ISO time the offer ends. */
  endsAt: string;
  /** Text shown above the boxes. */
  label?: string;
  /** "dark" boxes for light backgrounds, "light" boxes for dark ones. */
  tone?: "dark" | "light";
  className?: string;
}

/**
 * Boxed countdown (days when more than a day is left, then hours, minutes,
 * seconds). Renders nothing until mounted, so the server HTML and the first
 * client render match, and nothing once the time is up.
 */
export function Countdown({ endsAt, label, tone = "dark", className = "" }: CountdownProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (now === null) return null;
  const diff = new Date(endsAt).getTime() - now;
  if (Number.isNaN(diff) || diff <= 0) return null;

  const pad = (v: number) => n(String(v).padStart(2, "0"));
  const DAY = 86_400_000;
  const days = Math.floor(diff / DAY);
  const units = [
    ...(days > 0 ? [{ v: n(days), l: t.home.daysLabel }] : []),
    { v: pad(Math.floor((diff % DAY) / 3_600_000)), l: t.home.hoursLabel },
    { v: pad(Math.floor((diff % 3_600_000) / 60_000)), l: t.home.minutesLabel },
    { v: pad(Math.floor((diff % 60_000) / 1000)), l: t.home.secondsLabel },
  ];
  const box = tone === "dark" ? "bg-foreground text-background" : "bg-white text-stone-900";

  return (
    <div role="timer" aria-label={label ?? t.home.endsIn} className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {label && <span className="w-full text-[13.5px] opacity-80">{label}</span>}
      {units.map((u, i) => (
        <div key={i} className={`min-w-12 sm:min-w-14 rounded-xl px-1 py-1.5 text-center ${box}`}>
          <b className="block text-lg sm:text-[22px] leading-tight font-bold tabular-nums">{u.v}</b>
          <small className="text-[11px] opacity-75">{u.l}</small>
        </div>
      ))}
    </div>
  );
}

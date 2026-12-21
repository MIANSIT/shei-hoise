"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Gift } from "lucide-react";
import { CouponDiscountType } from "@/lib/types/enums";
import type { Coupon } from "@/lib/types/coupon";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { HomeDialog } from "./HomeDialog";

interface SpinWheelProps {
  /** The store's live storefront coupons; the wheel is left out when there are none. */
  coupons: Coupon[];
  storeSlug: string;
  currency: ReactNode;
}

const SPIN_MS = 4200;
/** Extra full turns before the wheel settles. */
const EXTRA_TURNS = 6;
const SLICE_COLORS = ["var(--primary)", "#1c1917"] as const;
const CONFETTI_COLORS = ["var(--primary)", "#facc15", "#22c55e", "#f97316"] as const;
const CONFETTI_COUNT = 40;

const storageKey = (slug: string) => `shei-wheel:${slug}`;

/** An even number of slices (4, 6 or 8), so two colours alternate with no equal neighbours. */
function sliceCount(couponCount: number): number {
  return couponCount >= 5 ? 8 : couponCount >= 3 ? 6 : 4;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function burstConfetti() {
  if (reducedMotion() || typeof Element.prototype.animate !== "function") return;
  for (let k = 0; k < CONFETTI_COUNT; k++) {
    const piece = document.createElement("div");
    Object.assign(piece.style, {
      position: "fixed",
      left: `${window.innerWidth / 2}px`,
      top: `${window.innerHeight / 2}px`,
      width: "9px",
      height: "14px",
      zIndex: "130",
      pointerEvents: "none",
      borderRadius: "2px",
      background: CONFETTI_COLORS[k % CONFETTI_COLORS.length],
    });
    piece.setAttribute("aria-hidden", "true");
    document.body.appendChild(piece);
    const angle = Math.random() * Math.PI * 2;
    const distance = 120 + Math.random() * 240;
    const animation = piece.animate(
      [
        { transform: "translate(0,0) rotate(0)", opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance + 200}px) rotate(${Math.random() * 720}deg)`,
          opacity: 0,
        },
      ],
      { duration: 1200 + Math.random() * 600, easing: "cubic-bezier(.2,.7,.4,1)" },
    );
    animation.onfinish = () => piece.remove();
    animation.oncancel = () => piece.remove();
  }
}

/**
 * The 🎁 button and the coupon wheel behind it. Every slice is one of the
 * store's own live coupons, so the prize is a code that really works at
 * checkout (limits and dates are still checked there). One spin per browser,
 * remembered on this device; the code stays visible afterwards.
 */
export function SpinWheel({ coupons, storeSlug, currency }: SpinWheelProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [open, setOpen] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [wonCode, setWonCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  /** true when the code was won in this visit, false when it was remembered from an earlier one. */
  const [spunNow, setSpunNow] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const slices = useMemo(() => {
    const count = sliceCount(coupons.length);
    return Array.from({ length: count }, (_, i) => coupons[i % coupons.length]);
  }, [coupons]);
  const step = 360 / slices.length;

  const label = useCallback(
    (c: Coupon) =>
      t.home.wheelOff.replace(
        "{value}",
        c.discount_type === CouponDiscountType.PERCENTAGE
          ? `${n(c.discount_value)}%`
          : `${currency}${n(c.discount_value)}`,
      ),
    [t, n, currency],
  );

  // A spin made earlier on this device: show its code again, if that coupon is still live.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey(storeSlug));
      if (stored && coupons.some((c) => c.code === stored)) setWonCode(stored);
    } catch {
      // Storage can be blocked; the wheel then simply allows another spin.
    }
  }, [storeSlug, coupons]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  if (coupons.length === 0) return null;

  const won = coupons.find((c) => c.code === wonCode) ?? null;

  const finish = (coupon: Coupon) => {
    setSpinning(false);
    setSpunNow(true);
    setWonCode(coupon.code);
    try {
      window.localStorage.setItem(storageKey(storeSlug), coupon.code);
    } catch {
      // Not remembering the spin is acceptable.
    }
    burstConfetti();
  };

  const handleSpin = () => {
    if (spinning || won) return;
    const winIndex = Math.floor(Math.random() * slices.length);
    const coupon = slices[winIndex];
    // Bring the winning slice under the pointer at the top.
    setRotation(360 * EXTRA_TURNS + (360 - (winIndex * step + step / 2)));
    if (reducedMotion()) {
      finish(coupon);
      return;
    }
    setSpinning(true);
    timers.current.push(setTimeout(() => finish(coupon), SPIN_MS + 100));
  };

  const handleCopy = () => {
    if (!won) return;
    navigator.clipboard?.writeText(won.code);
    setCopied(true);
    timers.current.push(setTimeout(() => setCopied(false), 1500));
  };

  const gradient = slices
    .map((_, k) => `${SLICE_COLORS[k % 2]} ${k * step}deg ${(k + 1) * step}deg`)
    .join(",");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.home.wheelButton}
        className="wheel-fab fixed bottom-6 left-4 z-60 grid h-14.5 w-14.5 place-items-center rounded-full text-primary-foreground shadow-[0_10px_24px_-8px_var(--primary)] transition-[bottom] duration-300"
        style={{ background: "linear-gradient(135deg,var(--primary),var(--primary-hover))" }}
      >
        <Gift className="h-6 w-6" aria-hidden />
      </button>

      <HomeDialog open={open} onClose={() => setOpen(false)} label={t.home.wheelTitle} maxWidth={420}>
        <div className="px-5 pb-6 pt-7 text-center">
          <h2 className="px-8 text-[22px] font-bold leading-snug">{t.home.wheelTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.home.wheelSub}</p>

          <div className="relative mx-auto my-5 aspect-square w-[min(280px,72vw)]">
            <span
              aria-hidden
              className="absolute -top-3.5 left-1/2 z-2 -ml-3.5 border-x-14 border-t-26 border-x-transparent border-t-stone-900"
            />
            <div
              aria-hidden
              className="relative h-full w-full rounded-full border-8 border-stone-900"
              style={{
                background: `conic-gradient(${gradient})`,
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(.12,.75,.1,1)` : "none",
              }}
            >
              {slices.map((coupon, k) => (
                <span
                  key={k}
                  className="absolute left-1/2 top-1/2 -mt-2.5 w-1/2 origin-left pr-4 text-right text-[13px] font-bold leading-5 text-white"
                  style={{ transform: `rotate(${k * step + step / 2 - 90}deg)` }}
                >
                  {label(coupon)}
                </span>
              ))}
            </div>
            <span
              aria-hidden
              className="absolute left-1/2 top-1/2 -m-7 grid h-14 w-14 place-items-center rounded-full border-[5px] border-stone-900 bg-white"
            >
              <Gift className="h-5 w-5 text-stone-900" />
            </span>
          </div>

          <div aria-live="polite" className="min-h-24">
            {won ? (
              <>
                <p className="font-semibold">
                  {spunNow ? t.home.wheelWon.replace("{prize}", label(won)) : t.home.wheelAlready}
                </p>
                <div className="mx-auto mt-2 inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-primary px-4 py-2 font-mono text-lg font-extrabold tracking-wider">
                  {won.code}
                  <button
                    type="button"
                    onClick={handleCopy}
                    aria-label={t.home.wheelCopy}
                    className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-600" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  </button>
                </div>
                <p className="mt-1.5 text-[12.5px] text-muted-foreground">
                  {copied ? t.home.wheelCopied : t.home.wheelUseCode}
                </p>
              </>
            ) : spinning ? (
              <p className="text-muted-foreground">{t.home.wheelSpinning}</p>
            ) : (
              <button
                type="button"
                onClick={handleSpin}
                className="inline-flex min-h-11.5 min-w-40 items-center justify-center rounded-full px-8 text-[15px] font-bold text-primary-foreground active:scale-95 transition-transform"
                style={{ background: "linear-gradient(90deg,var(--primary),var(--primary-hover))" }}
              >
                {t.home.wheelSpin}
              </button>
            )}
          </div>
        </div>
      </HomeDialog>
    </>
  );
}

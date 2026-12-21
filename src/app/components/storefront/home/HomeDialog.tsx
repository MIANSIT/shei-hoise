"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";

interface HomeDialogProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name of the dialog. */
  label: string;
  /** Widest the panel gets, in px. */
  maxWidth?: number;
  children: ReactNode;
}

/**
 * Centred modal of the home page (quick view, coupon wheel). Escape and a tap
 * on the dark area close it, the page behind stops scrolling, focus moves in
 * and goes back to the button that opened it. Always mounted so it can fade;
 * hidden, it is out of the tab order and invisible to screen readers.
 * Show/hide and position are inline styles on purpose, as in the cart drawer.
 */
export function HomeDialog({ open, onClose, label, maxWidth = 780, children }: HomeDialogProps) {
  const t = useTranslation();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div
      aria-hidden={!open}
      inert={!open}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        display: "grid",
        placeItems: "center",
        padding: 16,
        background: "rgba(0,0,0,.45)",
        opacity: open ? 1 : 0,
        visibility: open ? "visible" : "hidden",
        transition: "opacity 250ms, visibility 250ms",
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full overflow-auto rounded-3xl bg-card text-card-foreground shadow-2xl outline-none"
        style={{
          maxWidth,
          maxHeight: "92vh",
          transform: open ? "none" : "translateY(20px) scale(.97)",
          transition: "transform 300ms",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.home.quickClose}
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-muted text-foreground hover:bg-muted/70"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
        {children}
      </div>
    </div>
  );
}

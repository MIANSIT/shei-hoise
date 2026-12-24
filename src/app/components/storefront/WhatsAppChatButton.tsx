"use client";

import { isOwnDomainMode } from "@/lib/utils/storePath";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/lib/hook/useTranslation";
import { buildWhatsAppUrl } from "@/lib/utils/whatsappLink";

interface WhatsAppChatButtonProps {
  /** The store's contact phone, as the owner typed it. The button is hidden when empty. */
  phone: string | null | undefined;
  storeName: string;
}

/**
 * Styles live here (not in globals.css) so the button always looks the same
 * whatever the store theme or build cache does.
 */
const WA_CSS = `/* Storefront WhatsApp chat button: a green pill that slides in, floats, shines and pulses its online dot.
   On phones it is just the round icon. */
@keyframes wa-enter {
  0% { opacity: 0; transform: translateY(40px) scale(0.8); }
  70% { opacity: 1; transform: translateY(-6px) scale(1.04); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes wa-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-7px); }
}

@keyframes wa-shine {
  0%, 55% { transform: translateX(-130%) skewX(-20deg); }
  100% { transform: translateX(260%) skewX(-20deg); }
}

@keyframes wa-ping {
  0% { transform: scale(1); opacity: 0.7; }
  100% { transform: scale(2.6); opacity: 0; }
}

.wa-fab {
  display: block;
  animation: wa-enter 0.7s cubic-bezier(0.34, 1.4, 0.64, 1) 1s both;
}

.wa-fab-inner {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px;
  overflow: hidden;
  border-radius: 9999px;
  color: #fff;
  background: linear-gradient(135deg, #2be074 0%, #1fb855 55%, #128c7e 100%);
  box-shadow: 0 10px 28px rgba(18, 140, 126, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35);
  animation: wa-float 3.2s ease-in-out 2s infinite;
  transition: box-shadow 0.2s ease, transform 0.2s ease;
}

.wa-fab:hover .wa-fab-inner {
  box-shadow: 0 14px 34px rgba(18, 140, 126, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.wa-fab:active .wa-fab-inner {
  transform: scale(0.96);
}

.wa-fab-inner::after {
  content: "";
  position: absolute;
  inset: 0;
  width: 40%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent);
  animation: wa-shine 4.5s ease-in-out 2.5s infinite;
  pointer-events: none;
}

.wa-fab-icon {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  border-radius: 9999px;
  background: #fff;
}

.wa-fab-dot {
  position: absolute;
  top: 1px;
  right: 1px;
  width: 11px;
  height: 11px;
  border-radius: 9999px;
  background: #ff3b30;
  border: 2px solid #fff;
}

.wa-fab-dot::before {
  content: "";
  position: absolute;
  inset: -2px;
  border-radius: 9999px;
  background: #ff3b30;
  z-index: -1;
  animation: wa-ping 1.6s ease-out infinite;
}

.wa-fab-text {
  display: none;
  flex-direction: column;
  padding-right: 14px;
  line-height: 1.2;
  white-space: nowrap;
  text-align: left;
}

.wa-fab-text b {
  font-size: 15px;
  font-weight: 800;
}

.wa-fab-text small {
  font-size: 12px;
  opacity: 0.9;
}

@media (min-width: 640px) {
  .wa-fab-text {
    display: flex;
  }
}

/* People who ask their system to reduce motion get the button without any movement. */
@media (prefers-reduced-motion: reduce) {
  .wa-fab,
  .wa-fab-inner,
  .wa-fab-inner::after,
  .wa-fab-dot::before {
    animation: none;
  }
}`;

/** Pages where a floating button would sit in the way of paying. */
const HIDDEN_ON = ["/checkout", "/confirm-order"];

/** Round WhatsApp chat button fixed to the bottom-right of every store page. */
export function WhatsAppChatButton({ phone, storeName }: WhatsAppChatButtonProps) {
  const t = useTranslation();
  const pathname = usePathname();
  // The page the customer is on, known only in the browser. Kept in state so the link
  // itself carries it: no click handler is needed for the message to include the page.
  const [pageUrl, setPageUrl] = useState<string | null>(null);

  useEffect(() => {
    const { origin, pathname: path } = window.location;
    // Home is "/<slug>" on sheihoise.com, "/" on the store's own domain.
    const homeDepth = isOwnDomainMode() ? 0 : 1;
    const onStoreHome = path.replace(/\/+$/, "").split("/").filter(Boolean).length <= homeDepth;
    setPageUrl(onStoreHome ? null : `${origin}${path}`);
  }, [pathname]);

  if (!phone || phone.replace(/\D/g, "").length < 10) return null;
  if (HIDDEN_ON.some((segment) => pathname.includes(segment))) return null;

  const greeting = t.home.whatsappGreeting.replace("{store}", storeName);
  const href = buildWhatsAppUrl({
    phone,
    greeting,
    ...(pageUrl ? { pageLine: t.home.whatsappAboutThis, pageUrl } : {}),
  });

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.home.whatsappChat}
      title={t.home.whatsappChat}
      className="wa-fab fixed bottom-5 right-4 z-40 sm:right-6"
    >
      <style>{WA_CSS}</style>
      <span className="wa-fab-inner">
        <span className="wa-fab-icon">
          <svg viewBox="0 0 32 32" width="26" height="26" fill="#25D366" aria-hidden="true">
            <path d="M16.04 3C9.4 3 4 8.38 4 15.02c0 2.12.55 4.19 1.6 6.02L4 29l8.14-1.56a12.02 12.02 0 0 0 3.9.65h.01C22.68 28.1 28 22.72 28 16.08 28 9.4 22.68 3 16.04 3Zm0 22.06h-.01c-1.2 0-2.38-.32-3.4-.93l-.25-.15-4.83.93.96-4.7-.16-.26a9.9 9.9 0 0 1-1.52-5.27c0-5.46 4.45-9.9 9.92-9.9 2.65 0 5.14 1.03 7.01 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.46 9.38-9.62 9.38Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.47-2.4-1.5a9 9 0 0 1-1.66-2.07c-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.5.71.3 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
          </svg>
          <span className="wa-fab-dot" aria-hidden="true" />
        </span>
        <span className="wa-fab-text">
          <b>{t.home.whatsappLabel}</b>
          <small>{t.home.whatsappSub}</small>
        </span>
      </span>
    </a>
  );
}

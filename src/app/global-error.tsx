"use client";

import { useEffect } from "react";
import { useTranslation } from "@/lib/hook/useTranslation";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the
 * whole document, so it renders its own <html>/<body> and plain styles — the
 * app's CSS and providers may be what failed.
 */
export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const t = useTranslation();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 16,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <h1 style={{ fontSize: 24, margin: 0 }}>{t.errorPage.title}</h1>
        <p style={{ maxWidth: 420, margin: 0, color: "#555" }}>{t.errorPage.body}</p>
        <div style={{ display: "flex", gap: 12 }}>
          <button type="button" onClick={reset} style={{ padding: "8px 16px", cursor: "pointer" }}>
            {t.errorPage.retry}
          </button>
          {/* A full reload, not client navigation: the app shell itself failed. */}
          <button
            type="button"
            onClick={() => window.location.assign("/")}
            style={{ padding: "8px 16px", cursor: "pointer" }}
          >
            {t.errorPage.home}
          </button>
        </div>
      </body>
    </html>
  );
}

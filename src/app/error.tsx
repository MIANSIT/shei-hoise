"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/hook/useTranslation";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Shown when a page throws while rendering, instead of a blank screen. Covers
 * the storefront, dashboard and platform pages; the root layout stays mounted.
 */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  const t = useTranslation();

  useEffect(() => {
    // Server logs only carry the digest; keep the real error in the console.
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">
      <h1 className="text-2xl font-bold">{t.errorPage.title}</h1>
      <p className="max-w-md text-muted-foreground">{t.errorPage.body}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>{t.errorPage.retry}</Button>
        <Button variant="outline" asChild>
          <Link href="/">{t.errorPage.home}</Link>
        </Button>
      </div>
    </main>
  );
}

"use client";

import React, { useState } from "react";
import { Copy } from "lucide-react";
import ProductReviewsTable from "./ProductReviewsTable";
import StoreReviewsTable from "./StoreReviewsTable";
import { MenuLabel } from "@/app/components/admin/common/MenuLabel";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useTranslation } from "@/lib/hook/useTranslation";

type ReviewsTab = "product" | "store";

const TABS: { key: ReviewsTab; label: string }[] = [
  { key: "product", label: "Product Reviews" },
  { key: "store", label: "Store Reviews" },
];

const Reviews: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ReviewsTab>("product");
  const { storeSlug } = useCurrentUser();
  const notify = useSheiNotification();
  const t = useTranslation();

  // The public page where a logged-in customer can write a review of the store.
  const copyStoreReviewLink = async () => {
    const url = `${window.location.origin}/${storeSlug}/reviews`;
    try {
      await navigator.clipboard.writeText(url);
      notify.success(t.admin.storeReviewLinkCopied);
    } catch {
      notify.info(url);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground"><MenuLabel labelKey="menuReviews" /></h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {activeTab === "product"
            ? "Customer reviews across all your products."
            : "Customer reviews of your store as a seller."}{" "}
          Hide anything inappropriate — it won&apos;t show on the storefront until you show it
          again.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="inline-flex rounded-xl border border-border bg-card p-1">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "store" && storeSlug && (
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs text-muted-foreground">{t.admin.storeReviewLinkHint}</span>
          <button
            type="button"
            onClick={copyStoreReviewLink}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-accent transition-colors"
          >
            <Copy className="h-4 w-4" />
            {t.admin.copyStoreReviewLink}
          </button>
        </div>
      )}
      </div>

      {activeTab === "product" ? <ProductReviewsTable /> : <StoreReviewsTable />}
    </div>
  );
};

export default Reviews;

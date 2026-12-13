"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { usePermissions } from "@/lib/context/PermissionsContext";

/** Header search: jumps to the Orders list filtered by an order number or phone number. */
export function HeaderSearch() {
  const router = useRouter();
  const t = useTranslation();
  const { can, isOwner } = usePermissions();
  const [value, setValue] = useState("");

  if (!isOwner && !can("orders.view")) return null;

  return (
    <form
      role="search"
      className="hidden md:flex items-center gap-2 flex-1 max-w-md rounded-lg bg-muted px-3 py-2 focus-within:ring-2 focus-within:ring-primary/30"
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        if (!q) return;
        router.push(`/dashboard/orders?search=${encodeURIComponent(q)}`);
      }}
    >
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t.admin.headerSearchPlaceholder}
        aria-label={t.admin.headerSearchPlaceholder}
        className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </form>
  );
}

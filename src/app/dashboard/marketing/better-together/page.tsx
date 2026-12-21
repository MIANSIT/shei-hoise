"use client";

import { Spin } from "antd";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { MenuLabel } from "@/app/components/admin/common/MenuLabel";
import { TogetherSetsCard } from "@/app/components/admin/dashboard/marketing/togetherSets/TogetherSetsCard";

export default function BetterTogetherPage() {
  const { loading } = useCurrentUser();

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-foreground">
        <MenuLabel labelKey="menuBetterTogether" />
      </h1>
      <TogetherSetsCard />
    </div>
  );
}

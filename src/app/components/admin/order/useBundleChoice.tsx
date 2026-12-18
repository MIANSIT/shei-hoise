"use client";

import { useState } from "react";
import { App, Modal, Radio } from "antd";
import { useTranslation } from "@/lib/hook/useTranslation";
import { getBundleContentsMap } from "@/lib/queries/bundles/getBundleContentsMap";
import type { BundleItem } from "@/lib/types/product";

/** What was picked for a bundle: option_group_id -> bundle_item id, plus the picked names for the order line. */
export interface BundleChoice {
  selections: Record<string, string> | null;
  label: string | null;
}

interface Pending {
  name: string;
  groups: [string, BundleItem[]][];
  onPicked: (choice: BundleChoice) => void;
}

/** True when two lines of the same bundle were picked the same way. */
export function sameBundleChoice(a?: Record<string, string> | null, b?: Record<string, string> | null): boolean {
  const key = (v?: Record<string, string> | null) => JSON.stringify(Object.entries(v ?? {}).sort());
  return key(a) === key(b);
}

/**
 * Adding a bundle from the dashboard: a bundle with "choose one" slots opens a window to pick them,
 * any other bundle is added straight away. Render `modal` once in the screen that calls `askBundleChoice`.
 */
export function useBundleChoice() {
  const t = useTranslation();
  const { message } = App.useApp();
  const [pending, setPending] = useState<Pending | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});

  const askBundleChoice = async (bundle: { id: string; name: string }, onPicked: (choice: BundleChoice) => void) => {
    try {
      const items = (await getBundleContentsMap([bundle.id])).get(bundle.id) ?? [];
      const groups = new Map<string, BundleItem[]>();
      for (const item of items) {
        if (!item.option_group_id) continue;
        groups.set(item.option_group_id, [...(groups.get(item.option_group_id) ?? []), item]);
      }
      if (groups.size === 0) return onPicked({ selections: null, label: null });
      setPicked({});
      setPending({ name: bundle.name, groups: [...groups], onPicked });
    } catch (error) {
      console.error("Failed to load bundle choices:", error);
      message.error(t.admin.bundleChoiceFailed);
    }
  };

  const confirm = () => {
    if (!pending) return;
    const label = pending.groups
      .map(([groupId, options]) => options.find((o) => o.id === picked[groupId])?.component?.name)
      .filter(Boolean)
      .join(" + ");
    pending.onPicked({ selections: picked, label });
    setPending(null);
  };

  const modal = (
    <Modal
      open={!!pending}
      title={pending?.name}
      onCancel={() => setPending(null)}
      onOk={confirm}
      okText={t.admin.bundleChoiceAdd}
      okButtonProps={{ disabled: !pending || pending.groups.some(([groupId]) => !picked[groupId]) }}
    >
      {pending?.groups.map(([groupId, options]) => (
        <div key={groupId} className="mb-4">
          <p className="mb-2 font-semibold">{options[0].option_group_label || t.admin.bundleChoiceTitle}</p>
          <Radio.Group
            value={picked[groupId]}
            onChange={(e) => setPicked((prev) => ({ ...prev, [groupId]: e.target.value }))}
            className="flex! flex-col gap-2"
          >
            {options.map((option) => {
              const out = (option.component?.available_stock ?? 0) < option.quantity_needed;
              return (
                <Radio key={option.id} value={option.id} disabled={out}>
                  {option.component?.name ?? "—"} × {option.quantity_needed}
                  {out && <span className="ml-1 text-rose-500">({t.admin.bundleChoiceOut})</span>}
                </Radio>
              );
            })}
          </Radio.Group>
        </div>
      ))}
    </Modal>
  );

  return { askBundleChoice, modal };
}

"use client";

import React, { useState } from "react";
import { Modal, Select } from "antd";
import { bulkSetBrand, type ProductBrandOption } from "@/lib/queries/products/bulkSetBrand";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";

/** Select value for "take these products out of any brand". */
const NO_BRAND = "__none__";

interface BulkBrandModalProps {
  open: boolean;
  productIds: string[];
  brands: ProductBrandOption[];
  onClose: () => void;
  /** Called after the brand was set, so the list can be refetched. */
  onDone: () => void;
}

export function BulkBrandModal({ open, productIds, brands, onClose, onDone }: BulkBrandModalProps) {
  const notif = useSheiNotification();
  const [choice, setChoice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const count = productIds.length;
  const clearing = choice === NO_BRAND;

  const handleSave = async () => {
    if (!choice) return;
    setSaving(true);
    try {
      const result = await bulkSetBrand({ productIds, brandId: clearing ? null : choice });
      if (!result.success) {
        notif.error(result.error ?? "Could not set the brand.");
        return;
      }
      const note = result.alreadySet > 0 ? ` ${result.alreadySet} already ${clearing ? "had no brand" : "had it"}.` : "";
      notif.success(
        `${clearing ? "Brand removed from" : "Brand set on"} ${result.updated} product${result.updated !== 1 ? "s" : ""}.${note}`,
      );
      setChoice(null);
      onDone();
      onClose();
    } catch (err) {
      notif.error(err instanceof Error ? err.message : "Could not set the brand.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={<span className="text-sm font-bold">Set brand</span>}
      onOk={handleSave}
      onCancel={onClose}
      okText={clearing ? "Remove brand" : "Set brand"}
      okButtonProps={{ disabled: !choice, danger: clearing }}
      confirmLoading={saving}
      centered
      destroyOnHidden
    >
      <div className="flex flex-col gap-4 pt-2">
        <p className="text-xs text-muted-foreground m-0">
          Applies to {count} selected product{count !== 1 ? "s" : ""}. A product has one brand, so this replaces any
          brand it has now.
        </p>
        <Select
          size="large"
          showSearch
          optionFilterProp="label"
          placeholder="Choose a brand"
          value={choice}
          onChange={setChoice}
          options={[
            ...brands.map((b) => ({ value: b.id, label: b.name })),
            { value: NO_BRAND, label: "No brand (remove the brand)" },
          ]}
        />
      </div>
    </Modal>
  );
}

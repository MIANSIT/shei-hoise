"use client";

import React, { useState } from "react";
import { Modal, Select } from "antd";
import { bulkSetProductStatus } from "@/lib/queries/products/setProductStatus";
import { ProductStatus } from "@/lib/types/enums";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";

interface BulkStatusModalProps {
  open: boolean;
  productIds: string[];
  onClose: () => void;
  /** Called after the status was changed, so the list can be refetched. */
  onDone: () => void;
}

const OPTIONS: { value: ProductStatus; label: string; note: string }[] = [
  { value: ProductStatus.ACTIVE, label: "Active", note: "On your shop and available to buy." },
  { value: ProductStatus.INACTIVE, label: "Inactive", note: "Hidden from your shop. You can switch it back any time." },
  { value: ProductStatus.DRAFT, label: "Draft", note: "Hidden from your shop while you finish it." },
];

export function BulkStatusModal({ open, productIds, onClose, onDone }: BulkStatusModalProps) {
  const notif = useSheiNotification();
  const [status, setStatus] = useState<ProductStatus | null>(null);
  const [saving, setSaving] = useState(false);

  const count = productIds.length;
  const chosen = OPTIONS.find((o) => o.value === status);

  const handleSave = async () => {
    if (!status) return;
    setSaving(true);
    try {
      const result = await bulkSetProductStatus({ productIds, status });
      if (!result.success) {
        notif.error(result.error ?? "Could not change the status.");
        return;
      }
      const note = result.alreadySet > 0 ? ` ${result.alreadySet} already ${chosen?.label.toLowerCase()}.` : "";
      notif.success(
        `${result.updated} product${result.updated !== 1 ? "s" : ""} set to ${chosen?.label.toLowerCase()}.${note}`,
      );
      setStatus(null);
      onDone();
      onClose();
    } catch (err) {
      notif.error(err instanceof Error ? err.message : "Could not change the status.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={<span className="text-sm font-bold">Set status</span>}
      onOk={handleSave}
      onCancel={onClose}
      okText={status ? `Set to ${chosen?.label}` : "Set status"}
      okButtonProps={{ disabled: !status, danger: status !== null && status !== ProductStatus.ACTIVE }}
      confirmLoading={saving}
      centered
      destroyOnHidden
    >
      <div className="flex flex-col gap-4 pt-2">
        <p className="m-0 text-xs text-muted-foreground">
          Applies to {count} selected product{count !== 1 ? "s" : ""}.
        </p>
        <Select
          size="large"
          placeholder="Choose a status"
          value={status}
          onChange={setStatus}
          options={OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        />
        {chosen && <p className="m-0 text-xs text-muted-foreground">{chosen.note}</p>}
      </div>
    </Modal>
  );
}

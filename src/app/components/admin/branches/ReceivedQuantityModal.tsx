"use client";

import { useState } from "react";
import { InputNumber, Modal } from "antd";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { setTransferReceivedQuantity } from "@/lib/queries/branches/transfers";
import type { TransferItem, TransferListItem } from "@/lib/queries/branches/types";

interface ReceivedQuantityModalProps {
  /** The transfer and the product line being corrected. */
  target: { transfer: TransferListItem; item: TransferItem };
  onClose: () => void;
  onSaved: () => void;
}

/**
 * "3 were sent but only 2 arrived": enter how many really arrived. The rest goes back to the sending branch.
 * Mount it only while correcting a line, so it starts fresh each time.
 */
export function ReceivedQuantityModal({ target, onClose, onSaved }: ReceivedQuantityModalProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const notify = useSheiNotification();
  const { transfer, item } = target;
  const [quantity, setQuantity] = useState<number | null>(item.quantity - 1);
  const [saving, setSaving] = useState(false);

  const product = item.variantName ? `${item.productName} — ${item.variantName}` : item.productName;
  const valid = quantity !== null && quantity >= 0 && quantity < item.quantity;

  const save = async () => {
    if (!valid || quantity === null) return;
    setSaving(true);
    const result = await setTransferReceivedQuantity(transfer.id, item.id, quantity);
    setSaving(false);
    if (!result.ok) {
      notify.error(result.error);
      return;
    }
    notify.success(t.branches.toastQuantityFixed.replace("{number}", transfer.transferNumber));
    onSaved();
    onClose();
  };

  return (
    <Modal
      open
      onCancel={onClose}
      onOk={save}
      title={t.branches.fixQuantityTitle}
      okText={t.branches.fixQuantitySave}
      cancelText={t.branches.cancel}
      okButtonProps={{ loading: saving, disabled: !valid }}
    >
      <p className="m-0 mb-1 text-sm font-medium text-foreground">{product}</p>
      <p className="m-0 mb-3 text-xs text-muted-foreground">
        {(item.receivedAt ? t.branches.fixQuantityMarked : t.branches.fixQuantitySentCount).replace("{count}", n(item.quantity))}
      </p>
      <label className="block space-y-1">
        <span className="block text-sm text-foreground">{t.branches.fixQuantityArrived.replace("{branch}", transfer.toBranchName)}</span>
        <InputNumber
          autoFocus
          min={0}
          max={item.quantity - 1}
          precision={0}
          value={quantity}
          onChange={(v) => setQuantity(v === null ? null : Number(v))}
          className="w-32"
        />
      </label>
      {valid && quantity !== null && (
        <p className="m-0 mt-3 rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
          {t.branches.fixQuantityResult.replace("{count}", n(item.quantity - quantity)).replace("{branch}", transfer.fromBranchName)}
        </p>
      )}
    </Modal>
  );
}

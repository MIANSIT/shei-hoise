"use client";

import { useEffect, useState } from "react";
import { Input, Modal } from "antd";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useBranches } from "@/lib/context/BranchContext";
import { getMembershipNumberPrefix, saveMembershipNumberPrefix } from "@/lib/queries/membership/membershipNumber";
import { todayInDhaka } from "@/lib/queries/membership/membershipTypes";
import { numberBase } from "@/lib/utils/membershipNumber";

interface NumberFormatModalProps {
  open: boolean;
  storeId: string;
  onClose: () => void;
}

/** Where the store sets the start of its membership numbers (e.g. "Paw"). */
export default function NumberFormatModal({ open, storeId, onClose }: NumberFormatModalProps) {
  const t = useTranslation();
  const { success, error: showError } = useSheiNotification();
  const { workBranch } = useBranches();
  const [prefix, setPrefix] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    getMembershipNumberPrefix(storeId)
      .then((saved) => {
        if (!cancelled) setPrefix(saved);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, storeId]);

  const example = `${numberBase(prefix, workBranch?.code?.replace(/\s+/g, "") ?? "", todayInDhaka().slice(2, 4))}001`;

  const save = async () => {
    setSaving(true);
    try {
      const result = await saveMembershipNumberPrefix(storeId, prefix);
      if (!result.success) {
        showError(result.error ?? t.admin.mbFailed);
        return;
      }
      success(t.admin.mbPrefixSaved);
      onClose();
    } catch {
      showError(t.admin.mbFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t.admin.mbNumberFormatTitle}
      onOk={save}
      onCancel={saving ? undefined : onClose}
      okText={t.admin.mbSave}
      cancelText={t.admin.mbCancel}
      confirmLoading={saving}
      okButtonProps={{ disabled: loading }}
      destroyOnHidden
    >
      <div className="space-y-2 pt-2">
        <label htmlFor="mb-prefix" className="block text-xs font-semibold text-muted-foreground">
          {t.admin.mbPrefixLabel}
        </label>
        <Input id="mb-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value.replace(/[^A-Za-z0-9]/g, ""))} maxLength={20} disabled={loading} />
        <p className="m-0 text-xs font-semibold text-foreground">{t.admin.mbPrefixExample.replace("{example}", example)}</p>
        <p className="m-0 text-[11px] text-muted-foreground">{t.admin.mbPrefixHint}</p>
      </div>
    </Modal>
  );
}

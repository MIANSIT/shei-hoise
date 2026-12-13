"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { PasswordField } from "@/app/components/common/PasswordField";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { STAFF_MIN_PASSWORD_LENGTH } from "@/lib/permissions/staffIdentity";

interface OwnerPasswordCardProps {
  email?: string | null;
}

/** Lets a store owner change their own login password. The current password is checked first. */
export function OwnerPasswordCard({ email }: OwnerPasswordCardProps) {
  const t = useTranslation();
  const notify = useSheiNotification();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email) {
      setError(t.admin.ownerPasswordFailed);
      return;
    }
    if (!current) {
      setError(t.admin.ownerPasswordCurrentRequired);
      return;
    }
    if (password.length < STAFF_MIN_PASSWORD_LENGTH || password.length > 72) {
      setError(t.staff.validationPassword);
      return;
    }
    if (password !== confirm) {
      setError(t.staff.passwordsDontMatch);
      return;
    }
    if (password === current) {
      setError(t.admin.ownerPasswordSame);
      return;
    }

    setSaving(true);
    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email,
        password: current,
      });
      if (verifyError) {
        setError(t.admin.ownerPasswordWrongCurrent);
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(t.admin.ownerPasswordFailed);
        return;
      }
      notify.success(t.staff.changeDone);
      setCurrent("");
      setPassword("");
      setConfirm("");
    } catch {
      setError(t.admin.ownerPasswordFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">{t.admin.ownerPasswordTitle}</h2>
          <p className="text-xs text-muted-foreground">{t.admin.ownerPasswordDesc}</p>
        </div>
      </div>

      <PasswordField
        id="owner-current-password"
        label={t.admin.ownerPasswordCurrent}
        value={current}
        onChange={setCurrent}
        disabled={saving}
      />
      <PasswordField
        id="owner-new-password"
        label={t.staff.fieldNewPassword}
        value={password}
        onChange={setPassword}
        disabled={saving}
      />
      <PasswordField
        id="owner-confirm-password"
        label={t.staff.fieldConfirmPassword}
        value={confirm}
        onChange={setConfirm}
        disabled={saving}
      />

      {error && (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? t.admin.storeMgmtSaving : t.admin.ownerPasswordSave}
        </Button>
      </div>
    </form>
  );
}

// components/common/PillField.tsx
"use client";

import { cn } from "@/lib/utils";
import { Info } from "lucide-react";

interface PillFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onKeyPress?: (e: React.KeyboardEvent) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  rightElement?: React.ReactNode;
  className?: string;
  required?: boolean;
  tooltip?: string;
  error?: string;
  maxLength?: number;
}

function PillLabel({
  label,
  required,
  tooltip,
}: {
  label: string;
  required?: boolean;
  tooltip?: string;
}) {
  return (
    <span className="mb-1.5 flex items-center gap-1 text-sm font-semibold text-foreground">
      {required && <span className="text-destructive">*</span>}
      {label}
      {tooltip && (
        <span title={tooltip} className="text-muted-foreground cursor-help">
          <Info size={12} />
        </span>
      )}
    </span>
  );
}

export function PillField({
  id,
  label,
  value,
  onChange,
  onKeyPress,
  type = "text",
  placeholder,
  disabled,
  autoFocus,
  rightElement,
  className,
  required,
  tooltip,
  error,
  maxLength,
}: PillFieldProps) {
  return (
    <div className={cn("relative", className)}>
      <PillLabel label={label} required={required} tooltip={tooltip} />
      <div
        className={cn(
          "flex h-12 items-center gap-2 rounded-xl border bg-muted/50 px-4 transition-[border-color,box-shadow] focus-within:ring-[3px]",
          error
            ? "border-destructive focus-within:ring-destructive/20"
            : "border-transparent focus-within:border-chart-2 focus-within:ring-chart-2/20",
        )}
      >
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyPress={onKeyPress}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          maxLength={maxLength}
          className="min-w-0 flex-1 bg-transparent text-base tracking-wide outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
        />
        {rightElement}
      </div>
      {error ? (
        <p className="mt-1 ml-1 text-xs text-destructive">{error}</p>
      ) : (
        maxLength && (
          <p className="mt-1 mr-1 text-right text-[11px] text-muted-foreground">
            {value.length}/{maxLength}
          </p>
        )
      )}
    </div>
  );
}

interface PillShellProps {
  label: string;
  required?: boolean;
  tooltip?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

/** Same pill chrome as PillField, but for embedding a custom control (e.g. a Select) instead of a plain input. */
export function PillShell({
  label,
  required,
  tooltip,
  error,
  className,
  children,
}: PillShellProps) {
  return (
    <div className={cn("relative", className)}>
      <PillLabel label={label} required={required} tooltip={tooltip} />
      <div
        className={cn(
          "flex h-12 items-center rounded-xl border bg-muted/50 transition-[border-color,box-shadow] focus-within:ring-[3px]",
          error
            ? "border-destructive focus-within:ring-destructive/20"
            : "border-transparent focus-within:border-chart-2 focus-within:ring-chart-2/20",
        )}
      >
        {children}
      </div>
      {error && <p className="mt-1 ml-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

interface PillTextAreaProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  tooltip?: string;
  error?: string;
  rows?: number;
  className?: string;
}

export function PillTextArea({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
  required,
  tooltip,
  error,
  rows = 3,
  className,
}: PillTextAreaProps) {
  return (
    <div className={cn("relative", className)}>
      <PillLabel label={label} required={required} tooltip={tooltip} />
      <div
        className={cn(
          "rounded-xl border bg-muted/50 px-4 py-3 transition-[border-color,box-shadow] focus-within:ring-[3px]",
          error
            ? "border-destructive focus-within:ring-destructive/20"
            : "border-transparent focus-within:border-chart-2 focus-within:ring-chart-2/20",
        )}
      >
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          rows={rows}
          className="w-full resize-none bg-transparent text-base tracking-wide outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>
      {error && <p className="mt-1 ml-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

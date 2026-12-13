"use client";

import { useState } from "react";
import { Button, InputNumber, Popover } from "antd";
import { Gift } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";

interface GiftToggleProps {
  quantity: number;
  isGift: boolean;
  /** Make this many of the line's units free. */
  onGift: (count: number) => void;
  onRemove: () => void;
}

/** The "give this free" control on an order line. With more than one unit it asks how many are free. */
export function GiftToggle({ quantity, isGift, onGift, onRemove }: GiftToggleProps) {
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<number | null>(1);

  const button = (onClick?: () => void) => (
    <Button
      size="small"
      type={isGift ? "primary" : "default"}
      icon={<Gift size={13} aria-hidden="true" />}
      aria-pressed={isGift}
      onClick={onClick}
    >
      {isGift ? t.admin.giftRemove : t.admin.giftMark}
    </Button>
  );

  if (isGift) return button(onRemove);
  if (quantity <= 1) return button(() => onGift(1));

  const apply = () => {
    if (!count) return;
    onGift(count);
    setOpen(false);
  };

  return (
    <Popover
      trigger="click"
      open={open}
      onOpenChange={(next) => {
        if (next) setCount(quantity);
        setOpen(next);
      }}
      title={t.admin.giftHowMany}
      content={
        <div className="flex items-center gap-2">
          <InputNumber autoFocus min={1} max={quantity} precision={0} value={count} onChange={(v) => setCount(v)} onPressEnter={apply} aria-label={t.admin.giftHowMany} />
          <Button type="primary" size="small" disabled={!count} onClick={apply}>
            {t.admin.giftApply}
          </Button>
        </div>
      }
    >
      {button()}
    </Popover>
  );
}

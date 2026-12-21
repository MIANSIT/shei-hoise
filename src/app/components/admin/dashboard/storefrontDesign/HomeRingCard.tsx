"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Modal as AntModal } from "antd";
import { Check, GripVertical, ImageOff, Plus, X } from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import {
  getHomeRingForAdmin,
  saveHomeRing,
  searchHomeRingProducts,
} from "@/lib/queries/storefront/homeRing/homeRingAdmin";
import { HOME_RING_MAX, HOME_RING_MIN, type HomeRingProduct } from "@/lib/types/homeRing";

const SEARCH_DELAY_MS = 250;

function Thumb({ product }: { product: HomeRingProduct }) {
  return (
    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
      {product.image_url ? (
        <Image src={product.image_url} alt="" fill className="object-cover" unoptimized />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
          <ImageOff className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}

function SortablePick({
  product,
  priceText,
  removeLabel,
  onRemove,
}: {
  product: HomeRingProduct;
  priceText: string;
  removeLabel: string;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: product.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className={`flex items-center gap-3 rounded-xl border bg-card p-2.5 ${isDragging ? "shadow-lg ring-2 ring-primary" : "border-border"}`}
    >
      <div {...attributes} {...listeners} style={{ touchAction: "none" }} className="shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing">
        <GripVertical className="h-4.5 w-4.5" />
      </div>
      <Thumb product={product} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{product.name}</p>
        <p className="text-xs text-muted-foreground tabular-nums">{priceText}</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        title={removeLabel}
        aria-label={removeLabel}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-destructive transition-colors hover:bg-destructive/10"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * Storefront design card: the owner picks which products turn on the ring at
 * the top of the home page, and in what order. Nothing picked (or fewer than
 * HOME_RING_MIN) leaves the page on its automatic choice.
 */
export function HomeRingCard() {
  const t = useTranslation().homeRingAdmin;
  const n = useLocalNum();
  const notify = useSheiNotification();
  const { icon: currencyIcon } = useUserCurrencyIcon();
  const currency = currencyIcon ?? "৳";

  const [picks, setPicks] = useState<HomeRingProduct[]>([]);
  const [savedKey, setSavedKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<HomeRingProduct[]>([]);
  const [searching, setSearching] = useState(false);
  const searchSeq = useRef(0);

  const keyOf = (list: HomeRingProduct[]) => list.map((p) => p.id).join(",");
  const dirty = keyOf(picks) !== savedKey;

  useEffect(() => {
    let cancelled = false;
    getHomeRingForAdmin()
      .then((list) => {
        if (cancelled) return;
        setPicks(list);
        setSavedKey(keyOf(list));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Search as the owner types, ignoring answers that arrive after a newer search.
  const runSearch = useCallback((text: string) => {
    const seq = ++searchSeq.current;
    setSearching(true);
    searchHomeRingProducts(text)
      .then((list) => {
        if (seq === searchSeq.current) setResults(list);
      })
      .finally(() => {
        if (seq === searchSeq.current) setSearching(false);
      });
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    const id = setTimeout(() => runSearch(query), query ? SEARCH_DELAY_MS : 0);
    return () => clearTimeout(id);
  }, [pickerOpen, query, runSearch]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPicks((prev) => arrayMove(prev, prev.findIndex((p) => p.id === active.id), prev.findIndex((p) => p.id === over.id)));
  };

  const toggle = (product: HomeRingProduct) => {
    const picked = picks.some((p) => p.id === product.id);
    if (picked) {
      setPicks((prev) => prev.filter((p) => p.id !== product.id));
    } else if (picks.length >= HOME_RING_MAX) {
      notify.error(t.limitReached.replace("{max}", n(HOME_RING_MAX)));
    } else {
      setPicks((prev) => [...prev, product]);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await saveHomeRing(picks.map((p) => p.id));
      if (!result.success) {
        notify.error(result.error ?? t.saveFailed);
        return;
      }
      setSavedKey(keyOf(picks));
      notify.success(t.saved);
    } catch {
      notify.error(t.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const price = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-md">
          <h2 className="text-base font-bold text-foreground">{t.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t.intro.replace("{max}", n(HOME_RING_MAX))}</p>
        </div>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" />
          {t.add}
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">{t.loading}</p>
      ) : picks.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-border p-6 text-center text-sm text-muted-foreground">{t.empty}</div>
      ) : (
        <>
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            {t.selected.replace("{n}", n(picks.length)).replace("{max}", n(HOME_RING_MAX))}
          </p>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={picks.map((p) => p.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {picks.map((product) => (
                  <SortablePick
                    key={product.id}
                    product={product}
                    priceText={price(product.price)}
                    removeLabel={t.remove}
                    onRemove={() => setPicks((prev) => prev.filter((p) => p.id !== product.id))}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          {picks.length < HOME_RING_MIN && (
            <p className="mt-3 text-xs font-medium text-amber-700 dark:text-amber-400">
              {t.needMore.replace("{min}", n(HOME_RING_MIN))}
            </p>
          )}
        </>
      )}

      {(dirty || saving) && (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {t.save}
          </button>
        </div>
      )}

      <AntModal open={pickerOpen} title={t.pickerTitle} footer={null} onCancel={() => setPickerOpen(false)} destroyOnHidden>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="mb-3 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto" aria-busy={searching}>
          {results.length === 0 && !searching && <p className="py-6 text-center text-sm text-muted-foreground">{t.searchEmpty}</p>}
          {results.map((product) => {
            const picked = picks.some((p) => p.id === product.id);
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => toggle(product)}
                aria-pressed={picked}
                className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors ${
                  picked ? "border-primary bg-primary/5" : "border-border hover:bg-muted"
                }`}
              >
                <Thumb product={product} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{product.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{price(product.price)}</span>
                </span>
                {picked && <Check className="h-4.5 w-4.5 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setPickerOpen(false)}
            className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            {t.done}
          </button>
        </div>
      </AntModal>
    </div>
  );
}

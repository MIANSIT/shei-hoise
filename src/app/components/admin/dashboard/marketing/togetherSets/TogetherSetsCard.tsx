"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Modal as AntModal, Switch } from "antd";
import { Check, ImageOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { useSheiNotification } from "@/lib/hook/useSheiNotification";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import {
  deleteTogetherSet,
  getTogetherSetsForAdmin,
  saveTogetherSet,
  searchTogetherProducts,
  setTogetherSetActive,
} from "@/lib/queries/storefront/togetherSets/togetherSetsAdmin";
import type { HomeRingProduct } from "@/lib/types/homeRing";
import {
  TOGETHER_MAX_PRODUCTS,
  TOGETHER_MIN_PRODUCTS,
  type TogetherDiscountType,
  type TogetherSetAdminRow,
} from "@/lib/types/togetherSet";

const SEARCH_DELAY_MS = 250;

function Thumb({ product, size = 14 }: { product: HomeRingProduct; size?: 10 | 14 }) {
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-lg bg-muted ${size === 10 ? "h-10 w-10" : "h-14 w-14"}`}>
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

interface FormState {
  id?: string;
  name: string;
  products: HomeRingProduct[];
  discountType: TogetherDiscountType;
  discountValue: string;
  minItems: number;
  isActive: boolean;
}

const EMPTY_FORM: FormState = { name: "", products: [], discountType: "percentage", discountValue: "10", minItems: 2, isActive: true };

/**
 * Marketing card for Better together sets: a list of the owner's sets and a
 * form to make or change one (name, 2-6 products, the discount, how many
 * items the shopper must take). Saving also creates or updates the discount
 * coupon on the server; nothing about prices is decided in the browser.
 */
export function TogetherSetsCard() {
  const t = useTranslation().togetherAdmin;
  const n = useLocalNum();
  const notify = useSheiNotification();
  const { icon: currencyIcon } = useUserCurrencyIcon();
  const currency = currencyIcon ?? "৳";

  const [sets, setSets] = useState<TogetherSetAdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<HomeRingProduct[]>([]);
  const [searching, setSearching] = useState(false);
  const searchSeq = useRef(0);

  const load = useCallback(() => {
    getTogetherSetsForAdmin()
      .then(setSets)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runSearch = useCallback((text: string) => {
    const seq = ++searchSeq.current;
    setSearching(true);
    searchTogetherProducts(text)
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

  const money = (v: number) => `${currency}${n(Math.round(v).toLocaleString("en-IN"))}`;
  const offerText = (s: Pick<TogetherSetAdminRow, "discount_type" | "discount_value" | "min_items">) =>
    t.offerLine
      .replace("{value}", s.discount_type === "percentage" ? `${n(s.discount_value)}%` : money(s.discount_value))
      .replace("{n}", n(s.min_items));

  const openNew = () => setForm({ ...EMPTY_FORM });
  const openEdit = (s: TogetherSetAdminRow) =>
    setForm({
      id: s.id,
      name: s.name,
      products: s.products,
      discountType: s.discount_type,
      discountValue: String(s.discount_value),
      minItems: s.min_items,
      isActive: s.is_active,
    });

  const toggleProduct = (product: HomeRingProduct) => {
    setForm((prev) => {
      if (!prev) return prev;
      if (prev.products.some((p) => p.id === product.id)) {
        const products = prev.products.filter((p) => p.id !== product.id);
        return { ...prev, products, minItems: Math.min(prev.minItems, Math.max(2, products.length)) };
      }
      if (prev.products.length >= TOGETHER_MAX_PRODUCTS) {
        notify.error(t.limitReached.replace("{max}", n(TOGETHER_MAX_PRODUCTS)));
        return prev;
      }
      return { ...prev, products: [...prev.products, product] };
    });
  };

  const handleSave = async () => {
    if (!form) return;
    if (form.products.length < TOGETHER_MIN_PRODUCTS) {
      notify.error(t.needProducts.replace("{min}", n(TOGETHER_MIN_PRODUCTS)));
      return;
    }
    setSaving(true);
    try {
      const result = await saveTogetherSet(
        {
          name: form.name,
          product_ids: form.products.map((p) => p.id),
          discount_type: form.discountType,
          discount_value: Number(form.discountValue),
          min_items: form.minItems,
          is_active: form.isActive,
        },
        form.id,
      );
      if (!result.success) {
        notify.error(result.error);
        return;
      }
      notify.success(t.saved);
      setForm(null);
      load();
    } catch {
      notify.error(t.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (s: TogetherSetAdminRow, active: boolean) => {
    setSets((prev) => prev.map((x) => (x.id === s.id ? { ...x, is_active: active } : x)));
    const result = await setTogetherSetActive(s.id, active);
    if (!result.success) {
      notify.error(result.error);
      load();
    }
  };

  const handleDelete = (s: TogetherSetAdminRow) => {
    AntModal.confirm({
      title: t.deleteTitle,
      content: t.deleteBody,
      okText: t.remove,
      okButtonProps: { danger: true },
      onOk: async () => {
        const result = await deleteTogetherSet(s.id);
        if (!result.success) {
          notify.error(result.error);
          return;
        }
        notify.success(t.deleted);
        setSets((prev) => prev.filter((x) => x.id !== s.id));
      },
    });
  };

  const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t.limitNote}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" />
          {t.add}
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">{t.loading}</p>
      ) : sets.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t.empty}</div>
      ) : (
        <div className="space-y-2">
          {sets.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
              <div className="flex shrink-0 -space-x-2">
                {s.products.slice(0, 4).map((p) => (
                  <div key={p.id} className="rounded-lg ring-2 ring-card">
                    <Thumb product={p} size={10} />
                  </div>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{s.name}</p>
                <p className="text-xs text-muted-foreground">{offerText(s)}</p>
              </div>
              <Switch checked={s.is_active} onChange={(on) => handleToggle(s, on)} size="small" />
              <button
                type="button"
                onClick={() => openEdit(s)}
                title={t.edit}
                aria-label={t.edit}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(s)}
                title={t.remove}
                aria-label={t.remove}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-destructive transition-colors hover:bg-destructive/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <AntModal open={form !== null} title={form?.id ? t.formEdit : t.formNew} footer={null} onCancel={() => setForm(null)} destroyOnHidden>
        {form && (
          <div className="space-y-4">
            <label className="block text-sm font-semibold">
              {t.name}
              <input
                value={form.name}
                maxLength={60}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={t.namePlaceholder}
                className={`${inputClass} mt-1 font-normal`}
              />
            </label>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-sm font-semibold">
                  {t.products.replace("{n}", n(form.products.length)).replace("{max}", n(TOGETHER_MAX_PRODUCTS))}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t.addProducts}
                </button>
              </div>
              <div className="space-y-1.5">
                {form.products.map((p) => (
                  <div key={p.id} className="flex items-center gap-2.5 rounded-lg border border-border p-1.5">
                    <Thumb product={p} size={10} />
                    <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{money(p.price)}</span>
                    <button
                      type="button"
                      onClick={() => toggleProduct(p)}
                      aria-label={t.remove}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold">
                {t.discountType}
                <select
                  value={form.discountType}
                  onChange={(e) => setForm({ ...form, discountType: e.target.value as TogetherDiscountType })}
                  className={`${inputClass} mt-1 font-normal`}
                >
                  <option value="percentage">{t.typePercent}</option>
                  <option value="fixed_amount">{t.typeAmount}</option>
                </select>
              </label>
              <label className="block text-sm font-semibold">
                {t.discountValue}
                <input
                  type="number"
                  min={1}
                  value={form.discountValue}
                  onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                  className={`${inputClass} mt-1 font-normal`}
                />
              </label>
            </div>

            <label className="block text-sm font-semibold">
              {t.minItems}
              <select
                value={form.minItems}
                onChange={(e) => setForm({ ...form, minItems: Number(e.target.value) })}
                className={`${inputClass} mt-1 font-normal`}
              >
                {Array.from({ length: Math.max(1, form.products.length - 1) }, (_, i) => i + 2).map((count) => (
                  <option key={count} value={count}>
                    {t.minItemsUnit.replace("{n}", n(count))}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-sm font-semibold">
              <Switch checked={form.isActive} onChange={(on) => setForm({ ...form, isActive: on })} size="small" />
              {t.active}
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
              >
                {t.save}
              </button>
            </div>
          </div>
        )}
      </AntModal>

      <AntModal open={pickerOpen} title={t.pickerTitle} footer={null} onCancel={() => setPickerOpen(false)} destroyOnHidden>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className={`${inputClass} mb-3`}
        />
        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto" aria-busy={searching}>
          {results.length === 0 && !searching && <p className="py-6 text-center text-sm text-muted-foreground">{t.searchEmpty}</p>}
          {results.map((product) => {
            const picked = form?.products.some((p) => p.id === product.id) ?? false;
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => toggleProduct(product)}
                aria-pressed={picked}
                className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors ${
                  picked ? "border-primary bg-primary/5" : "border-border hover:bg-muted"
                }`}
              >
                <Thumb product={product} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{product.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{money(product.price)}</span>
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

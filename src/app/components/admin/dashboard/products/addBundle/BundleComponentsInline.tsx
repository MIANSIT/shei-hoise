"use client";

import React, { useEffect, useMemo, useState } from "react";
import { UseFormReturn } from "react-hook-form";
import { Select, InputNumber, Input, Button as AntButton, Space, Typography, notification } from "antd";
import Image from "next/image";
import { Trash2, Boxes, Layers } from "lucide-react";
import { BundleType, BundleItemType } from "@/lib/schema/bundleSchema";
import {
  getProductsWithVariants,
  ProductWithVariants,
} from "@/lib/queries/products/getProductsWithVariants";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";

const { Text } = Typography;
const { Option } = Select;

interface BundleComponentsInlineProps {
  form: UseFormReturn<BundleType>;
  storeId: string;
}

type Slot =
  | { kind: "single"; idx: number }
  | { kind: "group"; groupId: string; indices: number[] };

const BundleComponentsInline: React.FC<BundleComponentsInlineProps> = ({
  form,
  storeId,
}) => {
  const { watch, setValue, formState } = form;
  const items = watch("bundle_items") ?? [];
  const bundlePrice = watch("discounted_price") || watch("base_price") || 0;
  const [products, setProducts] = useState<ProductWithVariants[]>([]);
  const { currency } = useUserCurrencyIcon();
  const [notif, contextHolder] = notification.useNotification();

  useEffect(() => {
    if (!storeId) return;
    getProductsWithVariants({ storeId, excludeBundles: true })
      .then((res) => {
        setProducts(res.data);
      })
      .catch((err) => {
        console.error("Failed to load products for bundle picker:", err);
        notif.error({ title: "Failed to load products" });
      });
  }, [storeId, notif]);

  const slots = useMemo<Slot[]>(() => {
    const seenGroups = new Set<string>();
    const result: Slot[] = [];
    items.forEach((item, idx) => {
      if (item.option_group_id) {
        if (seenGroups.has(item.option_group_id)) return;
        seenGroups.add(item.option_group_id);
        const indices = items.reduce<number[]>((acc, it, i) => {
          if (it.option_group_id === item.option_group_id) acc.push(i);
          return acc;
        }, []);
        result.push({ kind: "group", groupId: item.option_group_id, indices });
      } else {
        result.push({ kind: "single", idx });
      }
    });
    return result;
  }, [items]);

  const emptyItem = (
    overrides: Partial<BundleItemType> = {}
  ): BundleItemType => ({
    component_product_id: "",
    component_variant_id: null,
    quantity_needed: 1,
    option_group_id: null,
    option_group_label: null,
    ...overrides,
  });

  const commit = (next: BundleItemType[]) =>
    setValue("bundle_items", next, { shouldDirty: true, shouldValidate: true });

  const handleAdd = () => {
    commit([...items, emptyItem()]);
  };

  const handleAddGroup = () => {
    const groupId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `group-${Date.now()}`;
    commit([
      ...items,
      emptyItem({ option_group_id: groupId, option_group_label: "Choose one", quantity_needed: 1 }),
      emptyItem({ option_group_id: groupId, option_group_label: "Choose one", quantity_needed: 1 }),
    ]);
  };

  const handleAddAlternative = (groupId: string, indices: number[]) => {
    const template = items[indices[0]];
    commit([
      ...items,
      emptyItem({
        option_group_id: groupId,
        option_group_label: template.option_group_label,
        quantity_needed: template.quantity_needed,
      }),
    ]);
  };

  const handleRemove = (idx: number) => {
    commit(items.filter((_, i) => i !== idx));
  };

  const handleRemoveOption = (idx: number) => {
    commit(items.filter((_, i) => i !== idx));
  };

  const handleRemoveGroup = (groupId: string) => {
    commit(items.filter((item) => item.option_group_id !== groupId));
  };

  const updateItem = (idx: number, patch: Partial<BundleItemType>) => {
    commit(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const updateGroup = (groupId: string, patch: Partial<BundleItemType>) => {
    commit(
      items.map((item) =>
        item.option_group_id === groupId ? { ...item, ...patch } : item
      )
    );
  };

  const errors = formState.errors.bundle_items;

  const componentValue = slots.reduce((sum, slot) => {
    const idx = slot.kind === "single" ? slot.idx : slot.indices[0];
    const item = items[idx];
    if (!item) return sum;
    const product = products.find((p) => p.id === item.component_product_id);
    if (!product) return sum;
    const variant = item.component_variant_id
      ? product.product_variants.find((v) => v.id === item.component_variant_id)
      : undefined;
    const unitPrice = variant
      ? variant.discounted_price ?? variant.base_price ?? 0
      : product.discounted_price ?? product.base_price ?? 0;
    return sum + unitPrice * item.quantity_needed;
  }, 0);
  const savings = componentValue - bundlePrice;

  // A product's picture: its own first image, else the first image of any variant
  // (many catalogs attach the photos to variants only).
  const productThumb = (product: ProductWithVariants): string | null =>
    product.product_images?.[0]?.image_url ??
    product.product_variants.flatMap((v) => v.product_images ?? [])[0]?.image_url ??
    null;

  const renderThumb = (product: ProductWithVariants, size: number) => {
    const url = productThumb(product);
    return (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-muted text-muted-foreground"
        style={{ width: size, height: size }}
      >
        {url ? (
          <Image src={url} alt="" width={size} height={size} className="h-full w-full object-cover" />
        ) : (
          <Boxes className="h-4 w-4" />
        )}
      </span>
    );
  };

  const renderProductSelect = (item: BundleItemType, onChange: (value: string) => void) => {
    const selected = products.find((p) => p.id === item.component_product_id);
    return (
      <>
        <Select
          placeholder="Select a product"
          value={item.component_product_id || undefined}
          style={{ width: "100%" }}
          size="large"
          showSearch
          loading={products.length === 0}
          options={products.map((product) => ({ value: product.id, label: product.name }))}
          filterOption={(input, option) => {
            const product = products.find((p) => p.id === option?.value);
            const needle = input.trim().toLowerCase();
            if (!product || !needle) return !!product;
            return (
              product.name.toLowerCase().includes(needle) ||
              (product.sku ?? "").toLowerCase().includes(needle)
            );
          }}
          // The list is as wide as the box, so it lines up and never runs off the screen; long names wrap.
          optionRender={(option) => {
            const product = products.find((p) => p.id === option.value);
            if (!product) return option.label;
            const variantCount = product.product_variants.filter((v) => v.is_active).length;
            return (
              <div className="flex items-center gap-3 py-0.5">
                {renderThumb(product, 36)}
                <div className="min-w-0 flex-1 whitespace-normal">
                  <p className="m-0 break-words text-sm font-medium leading-snug">{product.name}</p>
                  <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                    {[
                      product.sku ? `SKU: ${product.sku}` : null,
                      variantCount > 0 ? `${variantCount} variant${variantCount === 1 ? "" : "s"}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || " "}
                  </p>
                </div>
              </div>
            );
          }}
          onChange={onChange}
        />
        {/* The closed box shows one cut-off line, so the full name is repeated here. */}
        {selected && (
          <div className="mt-2 flex items-center gap-2.5">
            {renderThumb(selected, 36)}
            <p className="m-0 min-w-0 break-words text-xs font-medium leading-snug text-foreground">
              {selected.name}
              {selected.sku && <span className="font-normal text-muted-foreground"> · SKU: {selected.sku}</span>}
            </p>
          </div>
        )}
      </>
    );
  };

  const renderVariantSelect = (
    item: BundleItemType,
    activeVariants: ProductWithVariants["product_variants"],
    hasProduct: boolean,
    onChange: (value: string) => void
  ) => (
    <Select
      placeholder="Base product"
      value={item.component_variant_id ?? "no-variant"}
      style={{ width: "100%" }}
      size="large"
      disabled={!hasProduct || activeVariants.length === 0}
      onChange={onChange}
    >
      <Option value="no-variant">Base product</Option>
      {activeVariants.map((variant) => (
        <Option key={variant.id} value={variant.id}>
          {variant.variant_name}
        </Option>
      ))}
    </Select>
  );

  return (
    <section className="rounded-2xl border border-border bg-card p-6 lg:p-8">
      {contextHolder}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Boxes className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Included products</h2>
            <p className="text-xs text-muted-foreground">
              Pick the products (and quantities) this bundle is made of. Use a choice
              group when a slot can be fulfilled by more than one product or variant
              (e.g. Adult vs Kitten flavor) — the customer picks one at checkout.
            </p>
          </div>
        </div>
        <Space wrap>
          <AntButton onClick={handleAdd}>Add product</AntButton>
          <AntButton icon={<Layers className="h-4 w-4" />} onClick={handleAddGroup}>
            Add choice group
          </AntButton>
        </Space>
      </div>

      {slots.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No products added yet — click &quot;Add product&quot; to build the recipe.
        </p>
      )}

      <div className="space-y-4">
        {slots.map((slot) => {
          if (slot.kind === "single") {
            const idx = slot.idx;
            const item = items[idx];
            const selectedProduct = products.find(
              (p) => p.id === item.component_product_id
            );
            const activeVariants =
              selectedProduct?.product_variants.filter((v) => v.is_active) ?? [];

            return (
              <div
                key={idx}
                className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-4 lg:flex-row lg:items-end"
              >
                <div className="flex-1">
                  <Text className="mb-1.5 block text-sm font-medium">Product</Text>
                  {renderProductSelect(item, (value) =>
                    updateItem(idx, { component_product_id: value, component_variant_id: null })
                  )}
                </div>

                <div className="w-full lg:w-56">
                  <Text className="mb-1.5 block text-sm font-medium">Variant</Text>
                  {renderVariantSelect(item, activeVariants, !!selectedProduct, (value) =>
                    updateItem(idx, {
                      component_variant_id: value === "no-variant" ? null : value,
                    })
                  )}
                </div>

                <div className="w-full lg:w-32">
                  <Text className="mb-1.5 block text-sm font-medium">Quantity</Text>
                  <InputNumber
                    min={1}
                    style={{ width: "100%" }}
                    size="large"
                    value={item.quantity_needed}
                    onChange={(value) =>
                      updateItem(idx, { quantity_needed: Number(value) || 1 })
                    }
                  />
                </div>

                <AntButton
                  danger
                  type="text"
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => handleRemove(idx)}
                  aria-label="Remove product"
                />
              </div>
            );
          }

          // Choice group: shared label + quantity, 2+ alternative options.
          const { groupId, indices } = slot;
          const first = items[indices[0]];

          return (
            <div
              key={groupId}
              className="rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 p-4"
            >
              <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex-1">
                  <Text className="mb-1.5 block text-sm font-medium">
                    Slot label (shown to customers)
                  </Text>
                  <Input
                    size="large"
                    placeholder="e.g. Choose your kitchen flavor"
                    value={first.option_group_label ?? ""}
                    onChange={(e) => updateGroup(groupId, { option_group_label: e.target.value })}
                  />
                </div>
                <div className="w-full lg:w-32">
                  <Text className="mb-1.5 block text-sm font-medium">Quantity</Text>
                  <InputNumber
                    min={1}
                    style={{ width: "100%" }}
                    size="large"
                    value={first.quantity_needed}
                    onChange={(value) =>
                      updateGroup(groupId, { quantity_needed: Number(value) || 1 })
                    }
                  />
                </div>
                <AntButton danger onClick={() => handleRemoveGroup(groupId)}>
                  Remove group
                </AntButton>
              </div>

              <div className="space-y-2">
                {indices.map((idx) => {
                  const item = items[idx];
                  const selectedProduct = products.find(
                    (p) => p.id === item.component_product_id
                  );
                  const activeVariants =
                    selectedProduct?.product_variants.filter((v) => v.is_active) ?? [];

                  return (
                    <div
                      key={idx}
                      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 lg:flex-row lg:items-end"
                    >
                      <div className="flex-1">
                        <Text className="mb-1.5 block text-xs text-muted-foreground">
                          Alternative product
                        </Text>
                        {renderProductSelect(item, (value) =>
                          updateItem(idx, {
                            component_product_id: value,
                            component_variant_id: null,
                          })
                        )}
                      </div>
                      <div className="w-full lg:w-56">
                        <Text className="mb-1.5 block text-xs text-muted-foreground">
                          Variant
                        </Text>
                        {renderVariantSelect(item, activeVariants, !!selectedProduct, (value) =>
                          updateItem(idx, {
                            component_variant_id: value === "no-variant" ? null : value,
                          })
                        )}
                      </div>
                      <AntButton
                        danger
                        type="text"
                        icon={<Trash2 className="h-4 w-4" />}
                        disabled={indices.length <= 2}
                        onClick={() => handleRemoveOption(idx)}
                        aria-label="Remove alternative"
                      />
                    </div>
                  );
                })}
              </div>

              <AntButton
                className="mt-2"
                size="small"
                onClick={() => handleAddAlternative(groupId, indices)}
              >
                + Add alternative
              </AntButton>
            </div>
          );
        })}
      </div>

      {errors?.message && (
        <p className="mt-3 text-xs text-rose-500">{errors.message as string}</p>
      )}

      {slots.length > 0 && componentValue > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm">
          <span className="text-muted-foreground">
            Worth separately: <span className="font-medium text-foreground">{currency}{componentValue.toFixed(2)}</span>
          </span>
          {bundlePrice > 0 && (
            savings > 0 ? (
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                Customer saves {currency}{savings.toFixed(2)}
              </span>
            ) : (
              <span className="font-medium text-rose-500">
                Bundle price is {currency}{Math.abs(savings).toFixed(2)} more than buying separately
              </span>
            )
          )}
        </div>
      )}
    </section>
  );
};

export default BundleComponentsInline;

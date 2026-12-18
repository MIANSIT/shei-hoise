"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Dropdown, Input, Pagination, notification } from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";
import { Boxes, ChevronDown, Pencil, Trash2, Truck } from "lucide-react";
import { getBundles, BundleListItem } from "@/lib/queries/bundles/getBundles";
import { deleteProduct } from "@/lib/queries/products/deleteProduct";
import { setProductStatus } from "@/lib/queries/products/setProductStatus";
import { ProductStatus } from "@/lib/types/enums";
import { toggleProductFreeDelivery } from "@/lib/queries/products/toggleProductFreeDelivery";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import ConfirmModal from "@/app/components/admin/common/ConfirmModal";
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  DragHandle,
  SortableTableRow,
} from "@/app/components/admin/common/SortableTableRow";
import { reorderProducts } from "@/lib/queries/products/reorderProducts";
import { usePermissions } from "@/lib/context/PermissionsContext";
import { MenuLabel } from "@/app/components/admin/common/MenuLabel";

const PAGE_SIZE = 20;

const Bundles: React.FC = () => {
  const router = useRouter();
  const { can } = usePermissions();
  const { user } = useCurrentUser();
  const { currency } = useUserCurrencyIcon();
  const [notif, contextHolder] = notification.useNotification();

  const [bundles, setBundles] = useState<BundleListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<BundleListItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  // Optimistic overrides so the toggle responds instantly without refetching
  // the page; rolled back if the write fails.
  const [freeDeliveryOverrides, setFreeDeliveryOverrides] = useState<
    Record<string, boolean>
  >({});
  const [togglingFreeDeliveryId, setTogglingFreeDeliveryId] = useState<
    string | null
  >(null);

  // Optimistic status, same idea as the free-delivery overrides above.
  const [statusOverrides, setStatusOverrides] = useState<Record<string, string>>({});
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const handleChangeStatus = async (bundle: BundleListItem, next: ProductStatus) => {
    const previous = statusOverrides[bundle.id] ?? bundle.status;
    if (previous === next) return;
    setStatusOverrides((prev) => ({ ...prev, [bundle.id]: next }));
    setStatusBusyId(bundle.id);
    try {
      await setProductStatus(bundle.id, next);
    } catch {
      setStatusOverrides((prev) => ({ ...prev, [bundle.id]: previous }));
      notif.error({ title: "Failed to change status" });
    } finally {
      setStatusBusyId(null);
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 0, tolerance: 5 },
    }),
    useSensor(KeyboardSensor),
  );

  // Bundles are rows in `products`, so they share the catalog's sort_order and
  // the same reorder call the product list uses.
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = bundles.findIndex((b) => b.id === active.id);
    const newIndex = bundles.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const previous = bundles;
    const reordered = arrayMove(bundles, oldIndex, newIndex);
    setBundles(reordered);

    const result = await reorderProducts(reordered.map((b) => b.id));
    if (!result.success) {
      setBundles(previous);
      notif.error({ title: "Couldn't save the new order" });
    }
  };

  const getFreeDelivery = (bundle: BundleListItem) =>
    freeDeliveryOverrides[bundle.id] ?? bundle.free_delivery;

  const handleToggleFreeDelivery = async (bundle: BundleListItem) => {
    const next = !getFreeDelivery(bundle);
    setFreeDeliveryOverrides((prev) => ({ ...prev, [bundle.id]: next }));
    setTogglingFreeDeliveryId(bundle.id);
    try {
      // Bundles are rows in `products`, so the product-level toggle applies.
      await toggleProductFreeDelivery(bundle.id, next);
    } catch {
      setFreeDeliveryOverrides((prev) => ({ ...prev, [bundle.id]: !next }));
      notif.error({ title: "Failed to update free delivery" });
    } finally {
      setTogglingFreeDeliveryId(null);
    }
  };

  const fetchBundles = useCallback(async () => {
    if (!user?.store_id) return;
    setLoading(true);
    try {
      const res = await getBundles({
        storeId: user.store_id,
        search,
        page,
        pageSize: PAGE_SIZE,
      });
      setBundles(res.data);
      setTotal(res.total);
    } catch (err) {
      console.error(err);
      notif.error({ title: "Failed to load bundles" });
    } finally {
      setLoading(false);
    }
  }, [user?.store_id, search, page, notif]);

  useEffect(() => {
    fetchBundles();
  }, [fetchBundles]);

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteProduct(pendingDelete.id);
      notif.success({ title: `"${pendingDelete.name}" deleted.` });
      setPendingDelete(null);
      fetchBundles();
    } catch (err) {
      console.error(err);
      notif.error({ title: "Failed to delete bundle" });
    } finally {
      setDeleting(false);
    }
  };

  const statusPill = (bundle: BundleListItem) => {
    const status = statusOverrides[bundle.id] ?? bundle.status;
    const tone =
      status === "active"
        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        : status === "draft"
          ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
          : "bg-muted text-muted-foreground";
    const pillClass = `inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${tone}`;
    if (!can("products.edit")) return <span className={pillClass}>{status}</span>;
    return (
      <Dropdown
        trigger={["click"]}
        menu={{
          selectedKeys: [status],
          items: [
            { key: ProductStatus.ACTIVE, label: "Active (shown in shop)" },
            { key: ProductStatus.INACTIVE, label: "Inactive (hidden)" },
            { key: ProductStatus.DRAFT, label: "Draft (hidden)" },
          ],
          onClick: ({ key }) => handleChangeStatus(bundle, key as ProductStatus),
        }}
      >
        <button
          type="button"
          disabled={statusBusyId === bundle.id}
          aria-label={`Change status, now ${status}`}
          className={`${pillClass} cursor-pointer transition hover:opacity-80 disabled:opacity-50`}
        >
          {status}
          <ChevronDown className="size-3" />
        </button>
      </Dropdown>
    );
  };

  const availabilityChip = (bundle: BundleListItem) => (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        bundle.available > 0
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          : "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"
      }`}
    >
      {bundle.available} available
    </span>
  );

  const priceBlock = (bundle: BundleListItem) => {
    const price = bundle.discounted_price ?? bundle.base_price;
    return (
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span
            className={`text-base font-bold tracking-tight ${
              bundle.discounted_price ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
            }`}
          >
            {currency}
            {price}
          </span>
          {bundle.discounted_price ? (
            <span className="text-xs text-muted-foreground line-through">
              {currency}
              {bundle.base_price}
            </span>
          ) : null}
        </div>
        {bundle.component_value > price && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            Worth {currency}
            {bundle.component_value} separately
          </p>
        )}
      </div>
    );
  };

  const bundleImage = (bundle: BundleListItem, size: number) =>
    bundle.primary_image ? (
      <Image
        src={bundle.primary_image.image_url}
        alt={bundle.name}
        width={size}
        height={size}
        className="h-full w-full object-cover"
      />
    ) : (
      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
        <Boxes className="h-5 w-5" />
      </div>
    );

  const editBundle = (bundle: BundleListItem) =>
    router.push(`/dashboard/products/bundles/edit-bundle/${bundle.slug}`);

  const freeDeliveryTitle = (bundle: BundleListItem) =>
    getFreeDelivery(bundle)
      ? "Turn off free delivery — normal delivery charge applies"
      : "Turn on free delivery — orders with this bundle ship free";

  return (
    <div className="space-y-5">
      {contextHolder}
      <ConfirmModal
        isOpen={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleDelete}
        title="Delete bundle"
        message={`Delete "${pendingDelete?.name}"? This can't be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        type="warning"
        confirmLoading={deleting}
      />

      {/* ── Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground">
            <MenuLabel labelKey="menuBundles" />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Combos made of your existing products, sold as one item.
          </p>
        </div>
        {can("products.add") && (
          <button
            onClick={() => router.push("/dashboard/products/bundles/add-bundle")}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all duration-150 hover:bg-indigo-600 active:scale-95 sm:w-auto"
          >
            <PlusOutlined /> New bundle
          </button>
        )}
      </div>

      {/* ── Search + count ── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Input
          placeholder="Search bundles…"
          prefix={<SearchOutlined />}
          allowClear
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full sm:max-w-sm"
          size="large"
        />
        {!loading && (
          <span className="text-xs font-medium text-muted-foreground">
            {total} bundle{total === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {/* ── Phones and small tablets: cards ── */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
        {loading &&
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-border bg-card p-3">
              <div className="flex gap-3">
                <div className="h-20 w-20 rounded-xl bg-muted" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="h-4 w-3/4 rounded bg-muted" />
                  <div className="h-3 w-1/3 rounded bg-muted" />
                  <div className="h-4 w-1/2 rounded bg-muted" />
                </div>
              </div>
              <div className="mt-4 h-10 rounded-xl bg-muted" />
            </div>
          ))}

        {!loading && bundles.length === 0 && (
          <div className="col-span-full flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Boxes className="h-7 w-7" />
            </span>
            <p className="text-sm font-semibold text-foreground">
              {search ? "No bundles match your search" : "No bundles yet"}
            </p>
            <p className="max-w-xs text-xs text-muted-foreground">
              {search
                ? "Try a different word."
                : "Combine products you already sell into one offer, like a starter kit."}
            </p>
          </div>
        )}

        {!loading &&
          bundles.map((bundle) => (
            <article
              key={bundle.id}
              className="flex flex-col rounded-2xl border border-border bg-card p-3 shadow-sm"
            >
              <div className="flex gap-3">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-muted">
                  {bundleImage(bundle, 80)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-foreground">
                      {bundle.name}
                    </h3>
                    {statusPill(bundle)}
                  </div>
                  {bundle.sku && (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">SKU: {bundle.sku}</p>
                  )}
                  <div className="mt-1.5">{priceBlock(bundle)}</div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {bundle.component_count} product{bundle.component_count === 1 ? "" : "s"}
                </span>
                {availabilityChip(bundle)}
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-border/60 pt-3">
                {can("products.edit") && (
                  <button
                    onClick={() => editBundle(bundle)}
                    className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
                  >
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                )}
                <button
                  onClick={() => handleToggleFreeDelivery(bundle)}
                  disabled={togglingFreeDeliveryId === bundle.id || !can("products.edit")}
                  title={freeDeliveryTitle(bundle)}
                  aria-pressed={getFreeDelivery(bundle)}
                  className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-50 ${
                    getFreeDelivery(bundle)
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  <Truck className="h-4 w-4" /> Free delivery
                </button>
                {can("products.delete") && (
                  <button
                    onClick={() => setPendingDelete(bundle)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    aria-label="Delete bundle"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
      </div>

      {/* ── Tablets and computers: table (Contains / Status fold into the name below the xl width) ── */}
      <p className="hidden text-xs text-muted-foreground md:block">
        Drag a row by its handle to set the order shoppers see in your shop.
      </p>
      <div className="hidden overflow-hidden rounded-2xl border border-border bg-card shadow-sm md:block">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={bundles.map((b) => b.id)} strategy={verticalListSortingStrategy}>
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="w-11 px-2 py-3" aria-label="Reorder" />
                  <th className="px-4 py-3">Bundle</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="hidden px-4 py-3 xl:table-cell">Contains</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3 text-center">Free Delivery</th>
                  <th className="hidden px-4 py-3 xl:table-cell">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading &&
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse border-b border-border last:border-0">
                      <td colSpan={8} className="px-4 py-4">
                        <div className="h-9 rounded-lg bg-muted" />
                      </td>
                    </tr>
                  ))}
                {!loading && bundles.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                          <Boxes className="h-6 w-6" />
                        </span>
                        <p className="text-sm font-semibold text-foreground">
                          {search ? "No bundles match your search" : "No bundles yet"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {search
                            ? "Try a different word."
                            : "Combine products you already sell into one offer, like a starter kit."}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
                {!loading &&
                  bundles.map((bundle) => (
                    <SortableTableRow
                      key={bundle.id}
                      data-row-key={bundle.id}
                      className="border-b border-border transition-colors last:border-0 hover:bg-muted/30"
                    >
                      <td className="px-2 py-3">
                        <div className="flex justify-center">
                          <DragHandle />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-muted">
                            {bundleImage(bundle, 44)}
                          </div>
                          <div className="min-w-0">
                            <p className="line-clamp-2 break-words font-semibold leading-snug text-foreground">
                              {bundle.name}
                            </p>
                            {bundle.sku && (
                              <p className="truncate text-xs text-muted-foreground">SKU: {bundle.sku}</p>
                            )}
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground xl:hidden">
                              {bundle.component_count} product{bundle.component_count === 1 ? "" : "s"}
                              {statusPill(bundle)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{priceBlock(bundle)}</td>
                      <td className="hidden px-4 py-3 text-muted-foreground xl:table-cell">
                        {bundle.component_count} product{bundle.component_count === 1 ? "" : "s"}
                      </td>
                      <td className="px-4 py-3">{availabilityChip(bundle)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-center">
                          <button
                            onClick={() => handleToggleFreeDelivery(bundle)}
                            disabled={togglingFreeDeliveryId === bundle.id || !can("products.edit")}
                            title={freeDeliveryTitle(bundle)}
                            aria-pressed={getFreeDelivery(bundle)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                              getFreeDelivery(bundle)
                                ? "border-emerald-300 bg-emerald-50 text-emerald-500 hover:bg-emerald-100 dark:border-emerald-500 dark:bg-emerald-500/15"
                                : "border-border bg-card text-muted-foreground hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-400 dark:hover:bg-emerald-500/10"
                            }`}
                            aria-label="Toggle free delivery"
                          >
                            <Truck className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 xl:table-cell">{statusPill(bundle)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {can("products.edit") && (
                            <button
                              onClick={() => editBundle(bundle)}
                              className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                              aria-label="Edit bundle"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {can("products.delete") && (
                            <button
                              onClick={() => setPendingDelete(bundle)}
                              className="rounded-lg p-2 text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                              aria-label="Delete bundle"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </SortableTableRow>
                  ))}
              </tbody>
            </table>
          </SortableContext>
        </DndContext>
      </div>

      {total > PAGE_SIZE && (
        <div className="flex justify-center sm:justify-end">
          <Pagination
            current={page}
            pageSize={PAGE_SIZE}
            total={total}
            showSizeChanger={false}
            onChange={(p) => setPage(p)}
          />
        </div>
      )}
    </div>
  );
};

export default Bundles;

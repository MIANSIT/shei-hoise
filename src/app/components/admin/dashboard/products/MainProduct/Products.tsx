"use client";

import { getCategoriesQuery } from "@/lib/queries/categories/getCategories";
import { listProductBrandOptions, type ProductBrandOptions } from "@/lib/queries/products/bulkSetBrand";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { Button, Dropdown, Input, Space, Pagination, notification, Popover, Select } from "antd";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchOutlined, PlusOutlined, DownloadOutlined, QrcodeOutlined, LockOutlined } from "@ant-design/icons";
import { Star, ArrowUpDown, MoreHorizontal } from "lucide-react";
import ProductTable from "./ProductTable";
import { ExportProductsModal, UNCATEGORISED_KEY, type ProductExportOptions } from "./ExportProductsModal";
import { adjustMrp } from "@/lib/utils/mrpAdjust";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { ProductReorderList } from "./ProductReorderList";
import {
  getProductsWithVariants,
  ProductWithVariants,
  type ProductListSort,
} from "@/lib/queries/products/getProductsWithVariants";
import { useCurrentUser } from "@/lib/hook/useCurrentUser";
import { useFeatureGate } from "@/lib/hook/useFeatureGate";
import { useStore } from "@/lib/hook/stores/useStore";
import FeatureUpsell from "@/app/components/admin/common/FeatureUpsell";
import {
  getProductPublicUrl,
  renderProductQrDataUrl,
  openLabelPrintWindow,
} from "@/lib/utils/productQr";
import { sanitizeFilename } from "@/lib/utils/printWindow";
import { useUrlSync, parseInteger } from "@/lib/hook/filterWithUrl/useUrlSync";
import { ProductStatus } from "@/lib/types/enums";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { useBranches } from "@/lib/context/BranchContext";

const imageUrl = (images: { image_url: string; is_primary?: boolean | null }[] | null | undefined): string =>
  (images?.find((i) => i.is_primary) ?? images?.[0])?.image_url ?? "";

const slugifyBranch = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const Products: React.FC = () => {
  const t = useTranslation();
  const n = useLocalNum();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, storeSlug } = useCurrentUser();
  // Stores with branches: stock shown is the header's branch (the store total on "All branches").
  const { enabled: branchesOn, loading: branchesLoading, selectedBranchId, branches, canSeeAllBranches } = useBranches();
  const stockBranchId = branchesOn ? selectedBranchId : null;
  const { store } = useStore(user?.store_id ?? null);
  const { icon: currencyIcon } = useUserCurrencyIcon();
  const currencySymbol = typeof currencyIcon === "string" ? currencyIcon : "৳";
  const { allowed: qrAllowed } = useFeatureGate(user?.store_id, "qr");
  const { allowed: barcodeAllowed } = useFeatureGate(user?.store_id, "barcode");
  // Its own flag, separate from the Stock page's "export_data" (stock
  // export) and "trader_price_export" — each export surface is gated
  // individually so a plan can grant one without the others.
  const { allowed: csvExportAllowed } = useFeatureGate(user?.store_id, "product_csv_export");

  const statusConfig = [
    { key: "ALL", label: t.admin.allProductsFilter },
    { key: ProductStatus.ACTIVE, label: t.admin.activeFilter },
    { key: ProductStatus.INACTIVE, label: t.admin.inactiveFilter },
    { key: ProductStatus.DRAFT, label: t.admin.draftFilter },
  ];

  const [search, setSearch] = useUrlSync<string>("search", "", (v) => v ?? "");
  const [page, setPage] = useUrlSync<number>("page", 1, parseInteger);
  const [pageSize, setPageSize] = useUrlSync<number>(
    "pageSize",
    10,
    parseInteger,
  );
  const [status, setStatus] = useUrlSync<ProductStatus | "ALL">(
    "status",
    "ALL",
    (v) => v as ProductStatus | "ALL",
  );
  // A category id, "none" for products without one, or "" for all.
  const [category, setCategory] = useUrlSync<string>("category", "", (v) => v ?? "");
  const categoryFilter = category === "none" ? { uncategorised: true } : category ? { categoryId: category } : {};
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  // A brand id, "none" for products without one, or "" for all. Only used on plans with brands.
  const [brand, setBrand] = useUrlSync<string>("brand", "", (v) => v ?? "");
  const brandFilter = brand === "none" ? { noBrand: true } : brand ? { brandId: brand } : {};
  const [selectedCount, setSelectedCount] = useState(0);
  const [brandOptions, setBrandOptions] = useState<ProductBrandOptions>({ allowed: false, brands: [] });
  const [featuredOnly, setFeaturedOnly] = useUrlSync<boolean>(
    "featured",
    false,
    (v) => v === "true",
  );

  // Newest first by default, so a product you just saved is the first row.
  // "Store order" is the drag order customers see; only it allows dragging.
  const [sort, setSort] = useUrlSync<ProductListSort>(
    "sort",
    "newest",
    (v) => (v === "store" || v === "name" || v === "newest" ? v : "newest"),
  );

  const sortOptions = [
    { value: "newest", label: t.admin.productSortNewest },
    { value: "store", label: t.admin.productSortStore },
    { value: "name", label: t.admin.productSortName },
  ];

  const categorySelect = (className: string, size: "small" | "middle") => (
    <Select
      className={className}
      size={size}
      showSearch
      allowClear
      optionFilterProp="label"
      aria-label={t.admin.productCategoryFilter}
      placeholder={t.admin.productAllCategories}
      value={category || undefined}
      onChange={(value?: string) => {
        setCategory(value ?? "");
        setPage(1);
      }}
      options={[
        { value: "none", label: t.admin.productUncategorised },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
      ]}
    />
  );

  const brandSelect = (className: string, size: "small" | "middle") =>
    brandOptions.allowed && brandOptions.brands.length > 0 ? (
      <Select
        className={className}
        size={size}
        showSearch
        allowClear
        optionFilterProp="label"
        aria-label={t.admin.productBrandFilter}
        placeholder={t.admin.productAllBrands}
        value={brand || undefined}
        onChange={(value?: string) => {
          setBrand(value ?? "");
          setPage(1);
        }}
        options={[
          { value: "none", label: t.admin.productNoBrand },
          ...brandOptions.brands.map((b) => ({ value: b.id, label: b.name })),
        ]}
      />
    ) : null;

  const [localSearch, setLocalSearch] = useState(search);
  // Transient, not URL-synced — reorder mode is a view toggle on this same
  // page (see ProductReorderList), not a separate route or filter state.
  const [reorderMode, setReorderMode] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  // One-time landing from Add Product: ?justAdded=<id>. The list opens
  // newest-first, so the new product is the first row — highlight it for a
  // few seconds. Stripped from the URL so a refresh doesn't repeat it.
  useEffect(() => {
    const justAdded = searchParams.get("justAdded");
    if (!justAdded) return;
    setHighlightId(justAdded);
    router.replace("/dashboard/products", { scroll: false });
    const timer = setTimeout(() => setHighlightId(null), 6000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [products, setProducts] = useState<ProductWithVariants[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [printingLabels, setPrintingLabels] = useState(false);
  const [counts, setCounts] = useState<Record<ProductStatus | "ALL", number>>({
    [ProductStatus.ACTIVE]: 0,
    [ProductStatus.INACTIVE]: 0,
    [ProductStatus.DRAFT]: 0,
    ALL: 0,
  });
  const [featuredCount, setFeaturedCount] = useState(0);

  // Each fetch gets a number; only the newest may update the list, so a slow
  // response for an earlier keystroke can't overwrite the latest results.
  const latestRequestRef = useRef(0);

  const fetchProducts = useCallback(async () => {
    // Wait for the branch selection so the first list isn't the wrong branch's stock.
    if (!user?.store_id || branchesLoading) return;
    const requestId = ++latestRequestRef.current;
    setLoading(true);
    try {
      const res = await getProductsWithVariants({
        storeId: user.store_id,
        search,
        page,
        pageSize,
        status: status === "ALL" ? undefined : status,
        featured: featuredOnly ? true : undefined,
        ...categoryFilter,
        ...brandFilter,
        excludeBundles: true,
        sort,
        branchId: stockBranchId,
      });
      if (requestId !== latestRequestRef.current) return;
      setProducts(res.data);
      setTotal(res.total);
      setCounts(res.counts);
      setFeaturedCount(res.featuredCount);
    } catch (error) {
      if (requestId !== latestRequestRef.current) return;
      console.error("Failed to fetch products:", error);
    } finally {
      if (requestId === latestRequestRef.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- categoryFilter and brandFilter are rebuilt from `category` and `brand` each render
  }, [user?.store_id, search, page, pageSize, status, featuredOnly, category, brand, sort, stockBranchId, branchesLoading]);

  useEffect(() => {
    if (!user?.store_id) return;
    getCategoriesQuery(user.store_id).then(({ data, error }) => {
      if (error) {
        console.error("Failed to load categories for the product filter:", error);
        return;
      }
      setCategories(
        (data ?? [])
          .map((c: { id: string; name: string }) => ({ id: c.id, name: c.name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    });
  }, [user?.store_id]);

  useEffect(() => {
    if (!user?.store_id) return;
    listProductBrandOptions()
      .then(setBrandOptions)
      .catch(() => setBrandOptions({ allowed: false, brands: [] }));
  }, [user?.store_id]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    const handler = setTimeout(() => {
      if (localSearch !== search) {
        setSearch(localSearch);
        setPage(1);
      }
    }, 350);
    return () => clearTimeout(handler);
  }, [localSearch, search, setSearch, setPage]);

  // Export scope: "all" is the whole store; otherwise one branch's stock.
  const branchForScope = (scope: string) =>
    branchesOn ? branches.find((b) => b.id === scope) : undefined;

  // Everything matching the page's search/status filters for the chosen branch,
  // not just the visible page.
  const loadExportProducts = useCallback(
    async (scope: string): Promise<ProductWithVariants[]> => {
      if (!user?.store_id) return [];
      const res = await getProductsWithVariants({
        storeId: user.store_id,
        search,
        status: status === "ALL" ? undefined : status,
        featured: featuredOnly ? true : undefined,
        ...categoryFilter,
        ...brandFilter,
        excludeBundles: true,
        sort,
        branchId: branchesOn ? (branches.find((b) => b.id === scope)?.id ?? null) : null,
      });
      return res.data;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- categoryFilter and brandFilter are rebuilt from `category` and `brand` each render
    [user?.store_id, search, status, featuredOnly, category, brand, sort, branchesOn, branches],
  );

  const handleDownloadProductsCsv = async (
    { scope, mode, defaultChange, categoryChanges, includeImages }: ProductExportOptions,
    productsToExport: ProductWithVariants[],
  ) => {
    const exportBranch = branchForScope(scope);
    const exportSuffix = exportBranch ? `-${slugifyBranch(exportBranch.name)}` : "";

    setExporting(true);
    try {
      if (!productsToExport.length) {
        notification.info({
          message: t.admin.noProductsFound,
          description: t.admin.productNoProductsForDownload,
        });
        return;
      }

      const escape = (value: unknown): string => {
        if (value === null || value === undefined) return '""';
        const text = String(value).trim();
        if (!text) return '""';
        return `"${text.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
      };

      const rows: (string | number)[][] = [];

      for (const product of productsToExport) {
        const productAvailable =
          product.product_inventory?.reduce(
            (sum, item) => sum + (item.quantity_available ?? 0),
            0,
          ) ?? 0;
        const productReserved =
          product.product_inventory?.reduce(
            (sum, item) => sum + (item.quantity_reserved ?? 0),
            0,
          ) ?? 0;

        // A category's own change wins; everything else follows "All products".
        const change = categoryChanges[product.category_id ?? UNCATEGORISED_KEY] ?? defaultChange;
        const mrp = change ? { mode, value: change } : null;
        const productPrice = mrp ? adjustMrp(product, mrp.mode, mrp.value) : null;
        const productImage = includeImages ? imageUrl(product.product_images) : "";

        const baseRow = [
          product.id,
          product.name,
          product.slug,
          product.sku ?? "",
          product.category?.name ?? "",
          product.status,
          product.featured ? "Yes" : "No",
          product.free_delivery ? "Yes" : "No",
          productPrice?.base_price ?? product.base_price ?? 0,
          productPrice ? (productPrice.discounted_price ?? 0) : (product.discounted_price ?? 0),
          productAvailable,
          productReserved,
        ];

        if (!product.product_variants?.length) {
          rows.push([...baseRow, "", "", "", "", "", "", "", "", "", "", "", ...(includeImages ? [productImage, ""] : [])]);
          continue;
        }

        for (const variant of product.product_variants) {
          const variantAvailable =
            variant.product_inventory?.reduce(
              (sum, item) => sum + (item.quantity_available ?? 0),
              0,
            ) ?? 0;
          const variantReserved =
            variant.product_inventory?.reduce(
              (sum, item) => sum + (item.quantity_reserved ?? 0),
              0,
            ) ?? 0;

          const variantPrice = mrp ? adjustMrp(variant, mrp.mode, mrp.value) : null;

          rows.push([
            ...baseRow,
            variant.id,
            variant.variant_name ?? "",
            variant.sku ?? "",
            variantPrice?.base_price ?? variant.base_price ?? 0,
            variantPrice ? (variantPrice.discounted_price ?? 0) : (variant.discounted_price ?? 0),
            variantPrice ? (variantPrice.discount_amount ?? 0) : (variant.discount_amount ?? 0),
            variant.tp_price ?? 0,
            variant.weight ?? 0,
            variant.color ?? "",
            variant.is_active ? "Yes" : "No",
            variantAvailable,
            variantReserved,
            ...(includeImages ? [productImage, imageUrl(variant.product_images) || productImage] : []),
          ]);
        }
      }

      const header = [
        "Product ID",
        "Name",
        "Slug",
        "Product SKU",
        "Category",
        "Status",
        "Featured",
        "Free Delivery",
        "Base Price",
        "Discounted Price",
        "Product Stock Available",
        "Product Stock Reserved",
        "Variant ID",
        "Variant Name",
        "Variant SKU",
        "Variant Base Price",
        "Variant Discounted Price",
        "Variant Discount Amount",
        "Variant TP Price",
        "Variant Weight",
        "Variant Color",
        "Variant Active",
        "Variant Stock Available",
        "Variant Stock Reserved",
        ...(includeImages ? ["Product Image URL", "Variant Image URL"] : []),
      ];

      const csvContent = [header, ...rows]
        .map((row) => {
          return row.map((cell) => escape(cell)).join(",");
        })
        .join("\r\n");

      const blob = new Blob([csvContent], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `products${exportSuffix}_${new Date().toISOString().slice(0, 10)}.csv`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      notification.success({
        message: "Products downloaded",
        description: `CSV file downloaded successfully with ${rows.length} records.`,
      });
    } catch (error: unknown) {
      console.error("Failed to download products:", error);
      notification.error({
        message: t.admin.productDownloadFailed,
        description:
          error instanceof Error
            ? error.message
            : t.admin.productDownloadFailedDesc,
      });
    } finally {
      setExporting(false);
    }
  };

  const handlePrintAllQrLabels = async () => {
    if (!user?.store_id || !storeSlug) return;

    setPrintingLabels(true);
    try {
      const res = await getProductsWithVariants({
        storeId: user.store_id,
        search,
        status: status === "ALL" ? undefined : status,
        featured: featuredOnly ? true : undefined,
        ...categoryFilter,
        ...brandFilter,
        excludeBundles: true,
        sort,
        branchId: stockBranchId,
      });

      if (!res.data.length) {
        notification.info({
          message: t.admin.noProductsFound,
        });
        return;
      }

      const storeDisplayName = store?.store_name || "My Shop";
      const logoUrl = store?.logo_url;

      // Sized in mm, not px — these go straight onto product packaging, not
      // a display sheet, so each label stays small (22mm QR) and the grid
      // packs more of them per A4 page.
      const cards = await Promise.all(
        res.data.map(async (product) => {
          const url = getProductPublicUrl(storeSlug, product.slug);
          const dataUrl = await renderProductQrDataUrl(url, logoUrl);
          return (
            '<div style="border:1px dashed #999;border-radius:2mm;padding:2mm;break-inside:avoid;text-align:center;">' +
            (logoUrl
              ? `<img src="${logoUrl}" style="width:3.5mm;height:3.5mm;border-radius:1mm;object-fit:cover;" />`
              : "") +
            `<div style="font-size:6px;color:#555;margin:0.5mm 0 1mm;">${storeDisplayName}</div>` +
            `<img src="${dataUrl}" style="width:22mm;height:22mm;" />` +
            `<div style="font-weight:700;font-size:6.5px;margin-top:1mm;">${product.name}</div>` +
            "</div>"
          );
        }),
      );

      openLabelPrintWindow(
        sanitizeFilename(`${storeDisplayName}-QR-Labels`),
        `<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:3mm;">${cards.join("")}</div>`,
        "@page { size: A4; margin: 10mm; }",
      );
    } catch (error) {
      console.error("Failed to print QR labels:", error);
      notification.error({
        message: "Failed to generate QR labels",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setPrintingLabels(false);
    }
  };

  const handleAddProduct = () => router.push("/dashboard/products/add-product");

  return (
    <div className="space-y-5">
      {/* ── Page Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground leading-tight">
            {t.admin.productsTitle}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {t.admin.productsManage} · {n(counts.ALL)} {t.admin.totalItems}
          </p>
        </div>

        {/* Add Product — desktop */}
        <button
          onClick={handleAddProduct}
          className="hidden md:inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-95 text-white text-sm font-semibold shadow-lg shadow-indigo-500/30 transition-all duration-150 cursor-pointer"
        >
          <PlusOutlined className="text-base" />
          {t.admin.addProductBtn}
        </button>
      </div>

      {/* ── Toolbar ── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {/* Search */}
        <div className="flex w-full items-center gap-2 md:max-w-sm">
          <Space.Compact className="w-full">
            <Input
              placeholder={t.admin.searchProducts}
              allowClear
              size="large"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              onPressEnter={() => {
                setSearch(localSearch);
                setPage(1);
              }}
            />
            <Button
              size="large"
              type="primary"
              icon={<SearchOutlined />}
              onClick={() => {
                setSearch(localSearch);
                setPage(1);
              }}
            />
          </Space.Compact>

          {/* Phone: Reorder / QR labels / CSV live in one menu so they stop crowding the screen. */}
          <Dropdown
            trigger={["click"]}
            placement="bottomRight"
            menu={{
              items: [
                { key: "reorder", label: "Reorder", icon: <ArrowUpDown className="h-3.5 w-3.5" /> },
                {
                  key: "qr",
                  label: qrAllowed ? "Print All QR Labels" : "Print All QR Labels (Pro)",
                  icon: <QrcodeOutlined />,
                  disabled: !qrAllowed || !storeSlug || printingLabels,
                },
                {
                  key: "csv",
                  label: csvExportAllowed ? t.admin.productDownloadCsv : `${t.admin.productDownloadCsv} (Pro)`,
                  icon: <DownloadOutlined />,
                  disabled: !csvExportAllowed || exporting,
                },
              ],
              onClick: ({ key }) => {
                if (key === "reorder") setReorderMode(true);
                else if (key === "qr") void handlePrintAllQrLabels();
                else if (key === "csv") setExportModalOpen(true);
              },
            }}
          >
            <button
              type="button"
              aria-label="More actions"
              className="md:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </Dropdown>
        </div>

        {/* Download / QR labels — desktop; on a phone they are in the menu next to the search */}
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <Button
            icon={<ArrowUpDown className="h-3.5 w-3.5" />}
            onClick={() => setReorderMode(true)}
          >
            Reorder
          </Button>
          {qrAllowed ? (
            <Button
              icon={<QrcodeOutlined />}
              loading={printingLabels}
              disabled={!storeSlug}
              onClick={handlePrintAllQrLabels}
            >
              Print All QR Labels
            </Button>
          ) : (
            <Popover
              content={
                <FeatureUpsell
                  title="QR labels are a Pro feature"
                  description="Your current plan doesn't include QR code labels. Upgrade to print them for your catalog."
                />
              }
              trigger="click"
              placement="bottomRight"
            >
              <Button icon={<LockOutlined />}>Print All QR Labels</Button>
            </Popover>
          )}
          {csvExportAllowed ? (
            <Button
              icon={<DownloadOutlined />}
              loading={exporting}
              onClick={() => setExportModalOpen(true)}
            >
              {t.admin.productDownloadCsv}
            </Button>
          ) : (
            <Popover
              content={
                <FeatureUpsell
                  title="Product export is a Pro feature"
                  description="Your current plan doesn't include exporting your product catalog to CSV. Upgrade to download your full sheet anytime."
                />
              }
              trigger="click"
              placement="bottomRight"
            >
              <Button icon={<LockOutlined />}>{t.admin.productDownloadCsv}</Button>
            </Popover>
          )}
        </div>
      </div>

      <ExportProductsModal
        open={exportModalOpen}
        exporting={exporting}
        currencySymbol={currencySymbol}
        scopes={
          branchesOn
            ? [
                ...(canSeeAllBranches ? [{ value: "all", label: "All branches" }] : []),
                ...branches.map((b) => ({ value: b.id, label: b.name })),
              ]
            : []
        }
        onClose={() => setExportModalOpen(false)}
        loadProducts={loadExportProducts}
        onExport={async (options, list) => {
          await handleDownloadProductsCsv(options, list);
          setExportModalOpen(false);
        }}
      />

      {reorderMode && user?.store_id ? (
        <ProductReorderList
          storeId={user.store_id}
          highlightId={highlightId}
          onDone={() => {
            setReorderMode(false);
            setHighlightId(null);
            fetchProducts();
          }}
        />
      ) : (
        <>
      {/* Status filters — visible on desktop, hidden on mobile */}
      <div className="hidden md:flex items-center gap-1.5 flex-wrap">
        {statusConfig.map(({ key, label }) => {
          const isActive = status === key && !featuredOnly;
          return (
            <button
              key={key}
              onClick={() => {
                setStatus(key as ProductStatus | "ALL");
                setFeaturedOnly(false);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 cursor-pointer
                ${
                  isActive
                    ? "bg-indigo-500 border-indigo-500 text-white shadow-md shadow-indigo-500/25"
                    : "bg-card border-border text-muted-foreground hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                }`}
            >
              {label}
              <span
                className={`inline-flex items-center justify-center min-w-5 h-4.5 px-1.5 rounded-full text-[10px] font-bold
                ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {n(counts[key as ProductStatus | "ALL"] ?? 0)}
              </span>
            </button>
          );
        })}

        {/* Featured pill */}
        <button
          onClick={() => {
            setFeaturedOnly(!featuredOnly);
            setPage(1);
          }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 cursor-pointer
            ${
              featuredOnly
                ? "bg-amber-400 border-amber-400 text-white shadow-md shadow-amber-400/25"
                : "bg-card border-border text-muted-foreground hover:border-amber-400 hover:text-amber-500 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10"
            }`}
        >
          <Star
            className="w-3 h-3"
            fill={featuredOnly ? "currentColor" : "none"}
          />
          {t.admin.featuredFilter}
          <span
            className={`inline-flex items-center justify-center min-w-5 h-4.5 px-1.5 rounded-full text-[10px] font-bold
            ${
              featuredOnly
                ? "bg-white/20 text-white"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {n(featuredCount)}
          </span>
        </button>

        {categorySelect("ml-auto min-w-44", "small")}
        {brandSelect("min-w-40", "small")}

        <Select
          className="min-w-40"
          size="small"
          aria-label={t.admin.productSortLabel}
          value={sort}
          onChange={(v: ProductListSort) => {
            setSort(v);
            setPage(1);
          }}
          options={sortOptions}
        />
      </div>

      {/* Status chips — mobile: one swipeable row with counts */}
      <div className="md:hidden -mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 *:shrink-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {statusConfig.map(({ key, label }) => {
          const isActive = status === key && !featuredOnly;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStatus(key as ProductStatus | "ALL");
                setFeaturedOnly(false);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                isActive
                  ? "border-indigo-500 bg-indigo-500 text-white"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {label}
              <span
                className={`rounded-full px-1.5 text-[11px] font-bold ${
                  isActive ? "bg-white/25 text-white" : "bg-muted text-muted-foreground"
                }`}
              >
                {n(counts[key as ProductStatus | "ALL"] ?? 0)}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setFeaturedOnly(!featuredOnly);
            setPage(1);
          }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
            featuredOnly ? "border-amber-400 bg-amber-400 text-white" : "border-border bg-card text-muted-foreground"
          }`}
        >
          <Star className="h-3 w-3" fill={featuredOnly ? "currentColor" : "none"} />
          {t.admin.featuredFilter}
          <span
            className={`rounded-full px-1.5 text-[11px] font-bold ${
              featuredOnly ? "bg-white/25 text-white" : "bg-muted text-muted-foreground"
            }`}
          >
            {n(featuredCount)}
          </span>
        </button>
      </div>

      {/* Category / brand / sort — mobile: one swipeable row */}
      <div className="md:hidden -mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 *:shrink-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {categorySelect("min-w-40", "middle")}
        {brandSelect("min-w-40", "middle")}
        <Select
          className="min-w-40"
          aria-label={t.admin.productSortLabel}
          value={sort}
          onChange={(v: ProductListSort) => {
            setSort(v);
            setPage(1);
          }}
          options={sortOptions}
        />
      </div>

      {/* ── Table Card ── */}
      <div className="rounded-2xl border border-border/60 bg-card/50 shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden">
        <div className="">
          <ProductTable
            products={products}
            loading={loading}
            pagination={undefined}
            onDeleteSuccess={fetchProducts}
            onReorderSuccess={fetchProducts}
            onPricesUpdated={fetchProducts}
            storeSlug={storeSlug ?? undefined}
            storeName={store?.store_name ?? undefined}
            storeLogoUrl={store?.logo_url}
            qrAllowed={qrAllowed}
            barcodeAllowed={barcodeAllowed}
            allowDrag={sort === "store" && !search && !category && !brand}
            brands={brandOptions.allowed ? brandOptions.brands : undefined}
            onSelectionCountChange={setSelectedCount}
            highlightId={highlightId}
          />
        </div>
      </div>

      {/* ── Mobile Pagination ── */}
      <div className="md:hidden flex flex-col items-center gap-2 pt-1">
        <p className="text-xs text-muted-foreground">
          {total > 0
            ? `${n((page - 1) * pageSize + 1)}–${n(Math.min(page * pageSize, total))} ${t.admin.ofText} ${n(total)} ${t.admin.itemsLabel}`
            : t.admin.noItems}
        </p>
        <div className="flex items-center gap-2">
          <button
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card text-muted-foreground hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150"
          >
            {t.admin.prevBtn}
          </button>
          <span className="text-xs font-semibold text-foreground px-1">
            {n(page)} / {n(Math.ceil(total / pageSize) || 1)}
          </span>
          <button
            disabled={page >= Math.ceil(total / pageSize)}
            onClick={() => setPage(page + 1)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card text-muted-foreground hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150"
          >
            {t.admin.nextBtn}
          </button>
        </div>
      </div>

      {/* ── Desktop Pagination ── */}
      <div className="hidden md:flex items-center justify-between pt-1">
        <p className="text-xs text-muted-foreground">
          {total > 0
            ? `${t.admin.showingRange} ${n((page - 1) * pageSize + 1)}–${n(Math.min(page * pageSize, total))} ${t.admin.ofText} ${n(total)} ${t.admin.productsLabel}`
            : t.admin.noProductsFound}
        </p>
        <Pagination
          current={page}
          pageSize={pageSize}
          total={total}
          showSizeChanger
          onChange={(newPage, newPageSize) => {
            setPage(newPage);
            if (newPageSize !== pageSize) {
              setPageSize(newPageSize);
              setPage(1);
            }
          }}
        />
      </div>
        </>
      )}

      {/* ── FAB — mobile; hidden while products are ticked (the bulk bar takes the bottom) ── */}
      {selectedCount === 0 && (
      <button
        onClick={handleAddProduct}
        aria-label={t.admin.addProductBtn}
        className="md:hidden fixed bottom-20 right-4 z-30 flex h-12 items-center gap-2 rounded-2xl bg-indigo-500 px-5 text-sm font-bold text-white shadow-xl shadow-indigo-500/40 transition-all duration-150 hover:bg-indigo-600 active:scale-95 cursor-pointer"
      >
        <PlusOutlined className="text-base" />
        {t.admin.addProductBtn}
      </button>
      )}
    </div>
  );
};

export default Products;

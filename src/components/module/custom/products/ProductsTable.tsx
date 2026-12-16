"use client";

import React, { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  Warehouse,
} from "lucide-react";
import { useBranch } from "../../../../context/BranchContext";
import { useCachedData } from "../../../../hooks/useCachedData";
import {
  CACHE_KEYS,
  DEFAULT_STALE_TIMES,
  invalidateCache,
} from "../../../../lib/client-cache";
import { formatBdt } from "../../../../lib/formatters";
import {
  deleteProductAction,
  getProductsAction,
  updateProductAction,
  type IProduct,
  type IProductVariant,
} from "../../../../services/commerce/catalog.service";
import type { IInventoryItem } from "../../../../services/commerce/inventory.service";
import { ProductThumbnail } from "../../../common/ProductThumbnail";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";
import { usePermission } from "../../../shared/PermissionProvider";
import type { HangTagItem } from "./HangTagSheetModal";

const ConfirmModal = dynamic(
  () =>
    import("../../../common/feedback/ConfirmModal").then(
      (m) => m.ConfirmModal
    ),
  { ssr: false }
);

const HangTagSheetModal = dynamic(
  () => import("./HangTagSheetModal").then((m) => m.HangTagSheetModal),
  { ssr: false }
);

export interface ProductsTableProps {
  initialProducts: IProduct[];
  initialInventory?: IInventoryItem[];
}

const getCategoryLabel = (cat: IProduct["category"]) => {
  if (!cat) return "";
  return typeof cat === "string" ? cat : cat.name;
};

const getBrandLabel = (brand: IProduct["brand"]) => {
  if (!brand) return "";
  return typeof brand === "string" ? brand : brand.name;
};

export function ProductsTable({
  initialProducts,
  initialInventory = [],
}: ProductsTableProps) {
  const { selectedBranchId, selectedBranch } = useBranch();
  const { hasPermission } = usePermission();
  const canViewCost = hasPermission("products.view_cost");
  const canManageProducts = hasPermission("products.manage");
  const { data: products, mutate: mutateProducts } = useCachedData<IProduct[]>({
    cacheKey: CACHE_KEYS.products,
    initialData: initialProducts,
    staleTime: DEFAULT_STALE_TIMES.catalog,
    fetcher: async () => {
      const res = await getProductsAction();
      return res.success && Array.isArray(res.data) ? res.data : null;
    },
  });
  const [search, setSearch] = useState("");
  const [onlineFilter, setOnlineFilter] = useState<"ALL" | "ONLINE" | "POS_ONLY">(
    "ALL"
  );
  const [deleteTarget, setDeleteTarget] = useState<IProduct | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingVisibilityId, setTogglingVisibilityId] = useState<string | null>(
    null
  );
  const [tagSheetTarget, setTagSheetTarget] = useState<{
    productName: string;
    color?: string;
    tags: HangTagItem[];
  } | null>(null);

  const getVariantStock = useCallback(
    (variant: IProductVariant): number => {
      const records = variant.inventories ?? variant.stocks ?? [];
      if (records.length > 0) {
        const relevant =
          selectedBranchId === "ALL"
            ? records
            : records.filter((inv) => inv.branchId === selectedBranchId);
        return relevant.reduce((sum, inv) => {
          const available =
            inv.availableQty ??
            inv.availableStock ??
            Number(inv.stockQty ?? inv.physicalStock ?? 0) -
              Number(inv.reservedQty ?? inv.reservedStock ?? 0);
          return sum + Number(available || 0);
        }, 0);
      }

      if (variant.id && initialInventory.length > 0) {
        const matched = initialInventory.filter(
          (inv) =>
            inv.variantId === variant.id &&
            (selectedBranchId === "ALL" || inv.branchId === selectedBranchId)
        );
        return matched.reduce((sum, inv) => {
          const available =
            inv.availableQty ??
            inv.availableStock ??
            Number(inv.stockQty ?? inv.physicalStock ?? 0) -
              Number(inv.reservedQty ?? inv.reservedStock ?? 0);
          return sum + Number(available || 0);
        }, 0);
      }

      return 0;
    },
    [initialInventory, selectedBranchId]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (onlineFilter === "ONLINE" && !p.isOnlineVisible) return false;
      if (onlineFilter === "POS_ONLY" && p.isOnlineVisible) return false;
      if (!q) return true;
      const catName = getCategoryLabel(p.category).toLowerCase();
      const brandName = getBrandLabel(p.brand).toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        catName.includes(q) ||
        brandName.includes(q) ||
        (p.variants ?? []).some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            (v.barcode?.toLowerCase().includes(q) ?? false)
        )
      );
    });
  }, [products, search, onlineFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await deleteProductAction(deleteTarget.id);
      if (res.success) {
        mutateProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        invalidateCache("pos:products:");
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleOnlineVisibility = async (product: IProduct) => {
    const nextVal = !product.isOnlineVisible;
    setTogglingVisibilityId(product.id);
    const prevProducts = products;
    mutateProducts((prev) =>
      prev.map((p) =>
        p.id === product.id ? { ...p, isOnlineVisible: nextVal } : p
      )
    );
    try {
      const res = await updateProductAction(product.id, {
        isOnlineVisible: nextVal,
      });
      if (!res.success) {
        mutateProducts(prevProducts);
      } else {
        invalidateCache("pos:products:");
      }
    } catch {
      mutateProducts(prevProducts);
    } finally {
      setTogglingVisibilityId(null);
    }
  };

  const openPrintTagsSheet = useCallback((row: IProduct) => {
    const first = row.variants?.[0];
    const color = first?.attributes?.color ?? first?.color ?? undefined;
    const tags: HangTagItem[] = (row.variants ?? []).map((v) => {
      const size = v.attributes?.size ?? v.size ?? v.name ?? "STD";
      const price =
        typeof v.discountPrice === "number" &&
        v.discountPrice > 0 &&
        v.discountPrice < v.sellingPrice
          ? v.discountPrice
          : v.sellingPrice;
      return {
        size,
        sku: v.sku,
        barcode: v.barcode || v.sku,
        price,
      };
    });
    setTagSheetTarget({
      productName: row.name,
      color,
      tags,
    });
  }, []);

  const columns: IDataTableColumn<IProduct>[] = useMemo(
    () => [
    {
      header: "Garment",
      cell: (row) => {
        const thumb = row.thumbnailUrl || row.imageUrl;
        const first = row.variants?.[0];
        const color = first?.attributes?.color ?? first?.color;
        return (
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
              <ProductThumbnail
                src={thumb}
                alt={row.name}
                size={44}
                iconClassName="h-5 w-5 text-slate-400"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                  {row.name}
                </p>
                {color && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {color}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {[getCategoryLabel(row.category), getBrandLabel(row.brand)]
                  .filter(Boolean)
                  .join(" • ") || "Apparel"}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      header: "Price",
      cell: (row) => {
        const primary = row.variants?.[0];
        if (!primary) return <span className="text-xs text-slate-400">—</span>;
        const hasDiscount =
          typeof primary.discountPrice === "number" &&
          primary.discountPrice > 0 &&
          primary.discountPrice < primary.sellingPrice;
        return (
          <div className="text-sm">
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {formatBdt(
                hasDiscount ? primary.discountPrice : primary.sellingPrice
              )}
            </span>
            {hasDiscount && (
              <span className="ml-1.5 text-xs text-slate-400 line-through">
                {formatBdt(primary.sellingPrice)}
              </span>
            )}
          </div>
        );
      },
    },
    ...(canViewCost
      ? [
          {
            header: "Cost Price (৳)",
            cell: (row: IProduct) => {
              const primary = row.variants?.[0];
              if (!primary || typeof primary.costPrice !== "number") {
                return <span className="text-xs text-slate-400">—</span>;
              }
              const effectiveSelling =
                typeof primary.discountPrice === "number" &&
                primary.discountPrice > 0 &&
                primary.discountPrice < primary.sellingPrice
                  ? primary.discountPrice
                  : primary.sellingPrice;
              const marginPct =
                effectiveSelling > 0
                  ? Math.round(
                      ((effectiveSelling - primary.costPrice) /
                        effectiveSelling) *
                        100
                    )
                  : 0;
              return (
                <div className="flex flex-col gap-0.5 text-sm">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {formatBdt(primary.costPrice)}
                  </span>
                  {effectiveSelling > 0 && (
                    <span className="inline-flex w-fit rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      Margin: {marginPct}%
                    </span>
                  )}
                </div>
              );
            },
          },
        ]
      : []),
    {
      header: selectedBranch
        ? `Size Stock (${selectedBranch.code})`
        : "Size Stock Matrix",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {(row.variants ?? []).map((v) => {
            const sizeLabel = v.attributes?.size ?? v.size ?? v.name ?? "STD";
            const stock = getVariantStock(v);
            return (
              <span
                key={v.id ?? v.sku}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  stock <= 0
                    ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                    : stock <= 5
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                      : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                }`}
              >
                <span>{sizeLabel}:</span>
                <span className="font-bold">{stock}</span>
              </span>
            );
          })}
        </div>
      ),
    },
    {
      header: "Storefront",
      cell: (row) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            row.isOnlineVisible
              ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
          }`}
        >
          {row.isOnlineVisible ? (
            <>
              <Eye className="h-3 w-3" />
              Online Visible
            </>
          ) : (
            <>
              <EyeOff className="h-3 w-3" />
              Hidden Online
            </>
          )}
        </span>
      ),
    },
    {
      header: "Actions",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          {(row.variants?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => openPrintTagsSheet(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              title="Print hang-tag barcodes for all sizes"
            >
              <Tag className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Print Tags</span>
            </button>
          )}
          {canManageProducts && (
            <>
              <Link
                href={`/dashboard/products/${row.id}/edit`}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Edit garment"
              >
                <Pencil className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setDeleteTarget(row)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                title="Delete garment"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ],
  [canManageProducts, canViewCost, getVariantStock, openPrintTagsSheet, selectedBranch]
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="hidden flex-col gap-3 md:flex md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Apparel &amp; Clothing Catalog
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Garment catalog, live size-matrix stock, and printable hang-tag
            barcodes.
          </p>
        </div>

        {canManageProducts && (
          <Link
            href="/dashboard/products/new"
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Add Garment
          </Link>
        )}
      </div>

      {/* Mobile-First Products View (< md) */}
      <div className="space-y-3 md:hidden">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search garment, SKU, barcode, brand..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="no-scrollbar -mx-3.5 flex items-center gap-2 overflow-x-auto px-3.5 py-0.5">
          {(
            [
              { key: "ALL", label: "All Products" },
              { key: "ONLINE", label: "Online Visible" },
              { key: "POS_ONLY", label: "Hidden Online" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setOnlineFilter(f.key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold active:scale-95 transition-all ${
                onlineFilter === f.key
                  ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-900"
                  : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No garments found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try a different search or add a new product.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 pb-16">
            {filteredProducts.map((product) => {
              const variants = product.variants ?? [];
              const totalStock = variants.reduce(
                (sum, v) => sum + getVariantStock(v),
                0
              );
              const primary = variants[0];
              const sellingPrice = primary
                ? typeof primary.discountPrice === "number" &&
                  primary.discountPrice > 0 &&
                  primary.discountPrice < primary.sellingPrice
                  ? primary.discountPrice
                  : primary.sellingPrice
                : 0;
              const categoryLabel = getCategoryLabel(product.category);

              return (
                <div
                  key={product.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start gap-3">
                    <ProductThumbnail
                      src={product.thumbnailUrl}
                      alt={product.name}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {product.name}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {categoryLabel || "Apparel"} • {variants.length}{" "}
                            {variants.length === 1 ? "size" : "sizes"}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatBdt(sellingPrice)}
                        </p>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            totalStock <= 0
                              ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                              : totalStock <= 5
                                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                          }`}
                        >
                          Stock: {totalStock}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            product.isOnlineVisible
                              ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {product.isOnlineVisible ? "Online" : "POS Only"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Action Row */}
                  <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    {canManageProducts && (
                      <Link
                        href={`/dashboard/products/${product.id}/edit`}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Link>
                    )}
                    <Link
                      href="/dashboard/inventory"
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Warehouse className="h-3.5 w-3.5" />
                      Stock
                    </Link>
                    {canManageProducts && (
                      <button
                        type="button"
                        disabled={togglingVisibilityId === product.id}
                        onClick={() => void handleToggleOnlineVisibility(product)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 active:scale-95 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {product.isOnlineVisible ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            Show
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Floating + Add Product Button */}
        {canManageProducts && (
          <Link
            href="/dashboard/products/new"
            className="fixed right-4 bottom-24 z-30 inline-flex items-center gap-1.5 rounded-full bg-[var(--color-primary)] px-4 py-3 text-xs font-bold text-white shadow-lg shadow-blue-600/30 active:scale-95 transition-transform"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </Link>
        )}
      </div>

      {/* Desktop DataTable (md+) */}
      <div className="hidden md:block">
        <DataTable
        data={filteredProducts}
        columns={columns}
        getRowKey={(row) => row.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by garment name, SKU, barcode, or brand..."
        filters={
          <div className="flex items-center gap-1.5">
            {(
              [
                { key: "ALL", label: "All" },
                { key: "ONLINE", label: "Online Visible" },
                { key: "POS_ONLY", label: "Hidden Online" },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setOnlineFilter(f.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  onlineFilter === f.key
                    ? "bg-[var(--color-primary)] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        }
        emptyTitle="No garments in catalog"
        emptyDescription={
          search.trim() !== "" || onlineFilter !== "ALL"
            ? "No garments match your current search or visibility filter."
            : "Add your first apparel product with sizes, pricing, and hang-tag barcodes."
        }
        emptyAction={
          search.trim() !== "" || onlineFilter !== "ALL" ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setOnlineFilter("ALL");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            >
              Reset Filters
            </button>
          ) : canManageProducts ? (
            <Link
              href="/dashboard/products/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              Add First Product
            </Link>
          ) : null
        }
      />
      </div>

      {tagSheetTarget && (
        <HangTagSheetModal
          isOpen={Boolean(tagSheetTarget)}
          onClose={() => setTagSheetTarget(null)}
          {...tagSheetTarget}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          isOpen={Boolean(deleteTarget)}
          title="Delete Garment"
          description={`Delete "${deleteTarget.name}" and all size variants? This cannot be undone.`}
          confirmLabel="Delete"
          variant="danger"
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

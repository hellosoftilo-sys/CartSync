"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Barcode,
  Eye,
  EyeOff,
  Package,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useBranch } from "../../../../context/BranchContext";
import {
  deleteProductAction,
  type IProduct,
} from "../../../../services/custom/product.service";
import { ConfirmModal } from "../../../common/feedback/ConfirmModal";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";
import { BarcodeStickerModal } from "./BarcodeStickerModal";

export interface ProductsTableProps {
  initialProducts: IProduct[];
}

export function ProductsTable({ initialProducts }: ProductsTableProps) {
  const { selectedBranchId, selectedBranch } = useBranch();
  const [products, setProducts] = useState<IProduct[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [onlineFilter, setOnlineFilter] = useState<"ALL" | "ONLINE" | "POS_ONLY">(
    "ALL"
  );
  const [deleteTarget, setDeleteTarget] = useState<IProduct | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [stickerTarget, setStickerTarget] = useState<{
    productName: string;
    variantLabel: string;
    sku: string;
    barcode: string;
    price: number;
  } | null>(null);

  const getProductStock = (product: IProduct): number => {
    return (product.variants ?? []).reduce((total, variant) => {
      const stocks = variant.stocks ?? [];
      if (selectedBranchId === "ALL") {
        return (
          total +
          stocks.reduce(
            (s, st) => s + (st.availableStock ?? st.physicalStock - st.reservedStock),
            0
          )
        );
      }
      const branchStock = stocks.find((st) => st.branchId === selectedBranchId);
      if (!branchStock) return total;
      return (
        total +
        (branchStock.availableStock ??
          branchStock.physicalStock - branchStock.reservedStock)
      );
    }, 0);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (onlineFilter === "ONLINE" && !p.isOnlineVisible) return false;
      if (onlineFilter === "POS_ONLY" && p.isOnlineVisible) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category?.toLowerCase().includes(q) ?? false) ||
        (p.brand?.toLowerCase().includes(q) ?? false) ||
        (p.variants ?? []).some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            v.barcode.toLowerCase().includes(q)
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
        setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        setDeleteTarget(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: IDataTableColumn<IProduct>[] = [
    {
      header: "Product",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
            {row.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={row.imageUrl}
                alt={row.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <Package className="h-5 w-5 text-slate-400" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
              {row.name}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {[row.category, row.brand].filter(Boolean).join(" • ") ||
                "Uncategorized"}
            </p>
          </div>
        </div>
      ),
    },
    {
      header: "Variants & SKU",
      cell: (row) => {
        const primary = row.variants?.[0];
        const count = row.variants?.length ?? 0;
        return (
          <div>
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {count} variant{count === 1 ? "" : "s"}
            </span>
            {primary && (
              <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {primary.sku} {primary.barcode ? `• ${primary.barcode}` : ""}
              </p>
            )}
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
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              $
              {Number(
                hasDiscount ? primary.discountPrice : primary.sellingPrice
              ).toFixed(2)}
            </span>
            {hasDiscount && (
              <span className="ml-1.5 text-xs text-slate-400 line-through">
                ${Number(primary.sellingPrice).toFixed(2)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: selectedBranch ? `Stock (${selectedBranch.code})` : "Live Stock",
      cell: (row) => {
        const stock = getProductStock(row);
        return (
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              stock <= 0
                ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                : stock <= 5
                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            }`}
          >
            {stock} units
          </span>
        );
      },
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
      cell: (row) => {
        const firstVariant = row.variants?.[0];
        return (
          <div className="inline-flex items-center justify-end gap-1">
            {firstVariant && (
              <button
                type="button"
                onClick={() =>
                  setStickerTarget({
                    productName: row.name,
                    variantLabel: [firstVariant.size, firstVariant.color]
                      .filter(Boolean)
                      .join(" / "),
                    sku: firstVariant.sku,
                    barcode: firstVariant.barcode || firstVariant.sku,
                    price:
                      firstVariant.discountPrice &&
                      firstVariant.discountPrice > 0
                        ? firstVariant.discountPrice
                        : firstVariant.sellingPrice,
                  })
                }
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Preview barcode sticker"
              >
                <Barcode className="h-4 w-4" />
              </button>
            )}
            <Link
              href={`/dashboard/products/${row.id}/edit`}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              title="Edit product"
            >
              <Pencil className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              title="Delete product"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Products & Catalog
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Central SKU catalog, barcode labels, and multi-branch stock
            visibility.
          </p>
        </div>

        <Link
          href="/dashboard/products/new"
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </Link>
      </div>

      <DataTable
        data={filteredProducts}
        columns={columns}
        getRowKey={(row) => row.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by product name, SKU, barcode, or brand..."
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
        emptyTitle="No products in catalog"
        emptyDescription="Create your first product with variants, pricing, and barcodes."
      />

      {stickerTarget && (
        <BarcodeStickerModal
          isOpen={Boolean(stickerTarget)}
          onClose={() => setStickerTarget(null)}
          {...stickerTarget}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Product"
        description={`Delete "${deleteTarget?.name ?? ""}" and its variants? This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

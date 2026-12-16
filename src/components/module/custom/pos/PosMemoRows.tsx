"use client";

import React from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import type {
  IProduct,
  IProductVariant,
} from "../../../../services/commerce/catalog.service";
import { ProductThumbnail } from "../../../common/ProductThumbnail";

export interface PosCartItem {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  discount: number;
  maxStock: number;
}

export interface AddToCartPayload {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  variantLabel: string;
  unitPrice: number;
  maxStock: number;
}

interface PosProductRowProps {
  product: IProduct;
  getVariantBranchStock: (variant: IProductVariant) => number;
  getEffectivePrice: (variant: IProductVariant) => number;
  onAddVariant: (item: AddToCartPayload) => void;
  isHighlighted?: boolean;
}

export const PosProductGridCard = React.memo(function PosProductGridCard({
  product,
  getVariantBranchStock,
  getEffectivePrice,
  onAddVariant,
  isHighlighted = false,
}: PosProductRowProps) {
  const variants = product.variants ?? [];
  const primary = variants[0];
  const totalBranchStock = variants.reduce(
    (sum, v) => sum + getVariantBranchStock(v),
    0
  );
  const outOfStock = totalBranchStock <= 0;
  const isLowStock = !outOfStock && totalBranchStock <= 5;
  const displayPrice = primary ? getEffectivePrice(primary) : 0;
  const thumb = product.thumbnailUrl || product.imageUrl;

  return (
    <div
      className={`flex flex-col justify-between rounded-xl border bg-white p-2.5 shadow-xs transition-all dark:bg-slate-900 ${
        isHighlighted
          ? "border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/40 bg-[var(--color-primary)]/5"
          : outOfStock
            ? "border-slate-200 opacity-60 dark:border-slate-800"
            : "border-slate-200 hover:border-[var(--color-primary)] dark:border-slate-800"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-md border border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
          <ProductThumbnail
            src={thumb}
            alt={product.name}
            size={44}
            className="h-full w-full"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <p className="line-clamp-2 text-xs font-semibold leading-tight text-slate-900 dark:text-slate-100">
              {product.name}
            </p>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                outOfStock
                  ? "bg-rose-600 text-white"
                  : isLowStock
                    ? "bg-amber-500 text-slate-950"
                    : "bg-emerald-600 text-white"
              }`}
            >
              {outOfStock
                ? "Out"
                : isLowStock
                  ? `Low: ${totalBranchStock}`
                  : `In Stock (${totalBranchStock})`}
            </span>
          </div>
          <p className="mt-1 text-xs font-bold tabular-nums text-[var(--color-primary)]">
            {formatBdt(displayPrice)}
          </p>
        </div>
      </div>

      {variants.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
          {variants.map((v) => {
            const vStock = getVariantBranchStock(v);
            const vPrice = getEffectivePrice(v);
            const sizeLabel = v.attributes?.size ?? v.size ?? v.name ?? "STD";
            return (
              <button
                key={v.id ?? v.sku}
                type="button"
                disabled={vStock <= 0}
                title={`${sizeLabel} — ${vStock} left (${formatBdt(vPrice)})`}
                onClick={() =>
                  onAddVariant({
                    variantId: v.id ?? v.sku,
                    productId: product.id,
                    productName: product.name,
                    sku: v.sku,
                    barcode: v.barcode ?? v.sku,
                    variantLabel: [
                      v.attributes?.size ?? v.size,
                      v.attributes?.color ?? v.color,
                    ]
                      .filter(Boolean)
                      .join(" / "),
                    unitPrice: vPrice,
                    maxStock: vStock,
                  })
                }
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                  vStock <= 0
                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-800"
                    : "border-slate-200 bg-slate-50 text-slate-800 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <span>{sizeLabel}</span>
                <span className="text-[9px] font-normal opacity-75">
                  ({vStock})
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});

export const PosProductListRow = React.memo(function PosProductListRow({
  product,
  getVariantBranchStock,
  getEffectivePrice,
  onAddVariant,
  isHighlighted = false,
}: PosProductRowProps) {
  const variants = product.variants ?? [];
  const primary = variants[0];
  const totalBranchStock = variants.reduce(
    (sum, v) => sum + getVariantBranchStock(v),
    0
  );
  const outOfStock = totalBranchStock <= 0;
  const displayPrice = primary ? getEffectivePrice(primary) : 0;
  const thumb = product.thumbnailUrl || product.imageUrl;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 transition-all dark:bg-slate-900 ${
        isHighlighted
          ? "border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/40 bg-[var(--color-primary)]/5"
          : outOfStock
            ? "border-slate-200 opacity-60 dark:border-slate-800"
            : "border-slate-200 hover:border-[var(--color-primary)] dark:border-slate-800"
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
          <ProductThumbnail
            src={thumb}
            alt={product.name}
            size={36}
            className="h-full w-full"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
            {product.name}
          </p>
          <p className="truncate font-mono text-[10px] text-slate-500">
            {primary?.sku ?? "—"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-xs font-bold text-[var(--color-primary)]">
          {formatBdt(displayPrice)}
        </span>

        <div className="flex flex-wrap items-center gap-1">
          {variants.map((v) => {
            const vStock = getVariantBranchStock(v);
            const vPrice = getEffectivePrice(v);
            const sizeLabel = v.attributes?.size ?? v.size ?? v.name ?? "STD";
            return (
              <button
                key={v.id ?? v.sku}
                type="button"
                disabled={vStock <= 0}
                title={`${sizeLabel} — ${vStock} left (${formatBdt(vPrice)})`}
                onClick={() =>
                  onAddVariant({
                    variantId: v.id ?? v.sku,
                    productId: product.id,
                    productName: product.name,
                    sku: v.sku,
                    barcode: v.barcode ?? v.sku,
                    variantLabel: [
                      v.attributes?.size ?? v.size,
                      v.attributes?.color ?? v.color,
                    ]
                      .filter(Boolean)
                      .join(" / "),
                    unitPrice: vPrice,
                    maxStock: vStock,
                  })
                }
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                  vStock <= 0
                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-800"
                    : "border-slate-200 bg-slate-50 text-slate-800 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <span>{sizeLabel}</span>
                <span className="text-[9px] font-normal opacity-75">
                  ({vStock})
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});

interface PosCartItemRowProps {
  item: PosCartItem;
  canApplyDiscount: boolean;
  isFlashing?: boolean;
  onRemove: (variantId: string) => void;
  onDecrement: (variantId: string) => void;
  onIncrement: (variantId: string) => void;
  onDiscountChange: (variantId: string, discount: number) => void;
}

export const PosCartItemRow = React.memo(function PosCartItemRow({
  item,
  canApplyDiscount,
  isFlashing = false,
  onRemove,
  onDecrement,
  onIncrement,
  onDiscountChange,
}: PosCartItemRowProps) {
  return (
    <li
      className={`rounded-xl border p-2.5 transition-all ${
        isFlashing
          ? "animate-pos-flash border-emerald-400 bg-emerald-50/70 ring-2 ring-emerald-400/40 dark:border-emerald-600 dark:bg-emerald-950/40"
          : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
            {item.productName}
          </p>
          <p className="truncate font-mono text-[10px] text-slate-500">
            {item.sku}
            {item.variantLabel ? ` • ${item.variantLabel}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRemove(item.variantId)}
          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onDecrement(item.variantId)}
            className="p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-8 text-center text-xs font-bold tabular-nums">
            {item.quantity}
          </span>
          <button
            type="button"
            disabled={item.quantity >= item.maxStock}
            onClick={() => onIncrement(item.variantId)}
            className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        <div
          className="flex items-center gap-1.5"
          title={canApplyDiscount ? undefined : "Requires discount permission"}
        >
          <span className="text-[10px] text-slate-400">Disc:</span>
          <input
            type="number"
            min={0}
            step="0.01"
            disabled={!canApplyDiscount}
            value={item.discount || ""}
            onChange={(e) => {
              if (!canApplyDiscount) return;
              const val = Math.max(0, Number(e.target.value) || 0);
              onDiscountChange(item.variantId, val);
            }}
            placeholder="0"
            className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-800"
          />
        </div>

        <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
          {formatBdt(
            Math.max(0, item.unitPrice * item.quantity - item.discount)
          )}
        </p>
      </div>
    </li>
  );
});

"use client";

import React, { useState } from "react";
import { AlertTriangle, Loader2, Tag, Trash2, X } from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import {
  applyQuickDiscountAction,
  type IDeadStockItem,
} from "../../../../services/commerce/dead-stock.service";

const PRESET_PERCENTS = [10, 15, 20, 30] as const;

export interface QuickDiscountModalProps {
  item: IDeadStockItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updated: {
    variantId: string;
    discountPrice: number | null;
  }) => void;
  onNotify: (toast: { type: "success" | "error"; text: string }) => void;
}

export function QuickDiscountModal({
  item,
  isOpen,
  onClose,
  onSuccess,
  onNotify,
}: QuickDiscountModalProps) {
  const initialHasDiscount =
    item?.discountPrice !== null &&
    item?.discountPrice !== undefined &&
    item.discountPrice > 0;
  const initialDefaultPrice = item
    ? initialHasDiscount
      ? String(item.discountPrice)
      : Math.round(item.sellingPrice * 0.9) > 0
      ? String(Math.round(item.sellingPrice * 0.9))
      : ""
    : "";

  const [priceInput, setPriceInput] = useState(initialDefaultPrice);
  const [selectedPercent, setSelectedPercent] = useState<number | null>(
    item && !initialHasDiscount ? 10 : null
  );
  const [error, setError] = useState<string | null>(null);
  const isSubmitting = false;

  if (!isOpen || !item || !item.variantId) return null;

  const variantId = item.variantId;
  const sellingPrice = Number(item.sellingPrice || 0);
  const costPrice = Number(item.costPrice || 0);
  const parsedPrice = Number(priceInput);
  const isValidPrice =
    priceInput.trim() !== "" &&
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0 &&
    parsedPrice < sellingPrice;

  const discountPct =
    isValidPrice && sellingPrice > 0
      ? Math.round(((sellingPrice - parsedPrice) / sellingPrice) * 100)
      : 0;
  const unitMargin = isValidPrice ? parsedPrice - costPrice : 0;
  const isBelowCost = isValidPrice && parsedPrice < costPrice;
  const hasExistingDiscount =
    item.discountPrice !== null &&
    item.discountPrice !== undefined &&
    item.discountPrice > 0 &&
    item.discountPrice < sellingPrice;

  const handleSelectPercent = (pct: number) => {
    setSelectedPercent(pct);
    setError(null);
    const computed = Math.round(sellingPrice * (1 - pct / 100) * 100) / 100;
    setPriceInput(String(computed));
  };

  const handlePriceChange = (value: string) => {
    setSelectedPercent(null);
    setError(null);
    setPriceInput(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPrice) {
      setError(
        `Discount price must be greater than ৳0 and less than ${formatBdt(sellingPrice)}.`
      );
      return;
    }

    const previousDiscountPrice = item.discountPrice ?? null;
    const optimisticPrice =
      selectedPercent !== null
        ? Math.round(sellingPrice * (1 - selectedPercent / 100) * 100) / 100
        : parsedPrice;

    setError(null);
    // Optimistically update UI & close immediately
    onSuccess({ variantId, discountPrice: optimisticPrice });
    onNotify({
      type: "success",
      text: `Quick discount applied to ${item.productName}${
        item.variantName ? ` (${item.variantName})` : ""
      }.`,
    });
    onClose();

    try {
      const payload =
        selectedPercent !== null
          ? { discountPercent: selectedPercent }
          : { discountPrice: parsedPrice };

      const res = await applyQuickDiscountAction(variantId, payload);
      if (res.success) {
        const confirmedPrice = res.data?.discountPrice ?? optimisticPrice;
        if (confirmedPrice !== optimisticPrice) {
          onSuccess({ variantId, discountPrice: confirmedPrice });
        }
      } else {
        onSuccess({ variantId, discountPrice: previousDiscountPrice });
        onNotify({
          type: "error",
          text: res.message || "Failed to apply quick discount. Reverted.",
        });
      }
    } catch {
      onSuccess({ variantId, discountPrice: previousDiscountPrice });
      onNotify({
        type: "error",
        text: "Network error while updating discount. Reverted.",
      });
    }
  };

  const handleRemoveDiscount = async () => {
    const previousDiscountPrice = item.discountPrice ?? null;
    setError(null);

    // Optimistically remove discount immediately
    onSuccess({ variantId, discountPrice: null });
    onNotify({
      type: "success",
      text: `Discount removed from ${item.productName}.`,
    });
    onClose();

    try {
      const res = await applyQuickDiscountAction(variantId, {
        discountPrice: null,
      });
      if (!res.success) {
        onSuccess({ variantId, discountPrice: previousDiscountPrice });
        onNotify({
          type: "error",
          text: res.message || "Failed to remove discount. Reverted.",
        });
      }
    } catch {
      onSuccess({ variantId, discountPrice: previousDiscountPrice });
      onNotify({
        type: "error",
        text: "Network error while removing discount. Reverted.",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-discount-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <Tag className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="quick-discount-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Quick Discount
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {item.productName}
                {item.variantName ? ` · ${item.variantName}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Current Pricing Reference */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Unit Cost
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatBdt(costPrice)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Regular Selling
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatBdt(sellingPrice)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Quick Percentage Pills */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Quick Percentage Off
            </label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {PRESET_PERCENTS.map((pct) => {
                const active = selectedPercent === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSelectPercent(pct)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {pct}% OFF
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Discount Price Input */}
          <div>
            <label
              htmlFor="quick-discount-price"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Discount Price (৳)
            </label>
            <input
              id="quick-discount-price"
              type="number"
              step="0.01"
              min="0.01"
              max={sellingPrice > 0 ? sellingPrice - 0.01 : undefined}
              value={priceInput}
              onChange={(e) => handlePriceChange(e.target.value)}
              disabled={isSubmitting}
              placeholder="Enter discounted selling price"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Live Preview */}
          {isValidPrice && (
            <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  New Selling Price
                </span>
                <span className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatBdt(parsedPrice)}
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    -{discountPct}%
                  </span>
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Estimated Unit Margin
                </span>
                <span
                  className={`font-semibold ${
                    unitMargin >= 0
                      ? "text-slate-900 dark:text-slate-100"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatBdt(unitMargin)}
                </span>
              </div>
            </div>
          )}

          {isBelowCost && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                This price is below unit cost ({formatBdt(costPrice)}). You will
                incur a loss of {formatBdt(costPrice - parsedPrice)} per unit.
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {hasExistingDiscount ? (
              <button
                type="button"
                onClick={handleRemoveDiscount}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove Discount
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !isValidPrice}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Apply Discount
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

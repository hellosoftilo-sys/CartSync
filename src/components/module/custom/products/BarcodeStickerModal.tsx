"use client";

import React, { useState } from "react";
import { Printer, X } from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import {
  BarcodeStickerPrint,
  LABEL_PAPER_PRESETS,
  StickerLabelCard,
  type LabelPaperPreset,
} from "./BarcodeStickerPrint";

export interface BarcodeStickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  variantLabel?: string;
  sku: string;
  barcode: string;
  price: number;
  defaultQty?: number;
  defaultStoreName?: string;
}

function BarcodeStickerModalContent({
  onClose,
  productName,
  variantLabel,
  sku,
  barcode,
  price,
  defaultQty = 1,
  defaultStoreName,
}: Omit<BarcodeStickerModalProps, "isOpen">) {
  const [printQty, setPrintQty] = useState<number>(
    Math.max(1, Math.floor(defaultQty || 1))
  );
  const [storeHeader, setStoreHeader] = useState<string>(
    defaultStoreName?.trim() || siteConfig.appName
  );
  const [garmentName, setGarmentName] = useState<string>(productName);
  const [sizeLabel, setSizeLabel] = useState<string>(variantLabel ?? "");
  const [unitPrice, setUnitPrice] = useState<string>(String(price || 0));
  const [showPrice, setShowPrice] = useState<boolean>(true);
  const [preset, setPreset] = useState<LabelPaperPreset>("38x25");

  const parsedPrice = Number(unitPrice);
  const effectivePrice = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0;
  const effectiveQty = Math.max(1, Math.min(500, Math.floor(printQty || 1)));

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Print Barcode Stickers
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure thermal roll or A4 sheet layout and sticker quantity
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 grid gap-6 md:grid-cols-[1.15fr_0.85fr]">
            {/* Left: Editable Controls */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Sticker Quantity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={printQty}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setPrintQty(Number.isNaN(val) ? 1 : Math.max(1, val));
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Paper Size Preset
                  </label>
                  <select
                    value={preset}
                    onChange={(e) =>
                      setPreset(e.target.value as LabelPaperPreset)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {LABEL_PAPER_PRESETS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Store / Brand Header
                </label>
                <input
                  type="text"
                  value={storeHeader}
                  onChange={(e) => setStoreHeader(e.target.value)}
                  placeholder="e.g. Easy Fashion"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Garment Name
                </label>
                <input
                  type="text"
                  value={garmentName}
                  onChange={(e) => setGarmentName(e.target.value)}
                  placeholder="Garment title"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Size / Variant Label
                  </label>
                  <input
                    type="text"
                    value={sizeLabel}
                    onChange={(e) => setSizeLabel(e.target.value)}
                    placeholder="e.g. Navy / L"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Price (৳)
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={showPrice}
                        onChange={(e) => setShowPrice(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-[var(--color-primary)] focus:ring-0"
                      />
                      Show Price
                    </label>
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    disabled={!showPrice}
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Right: Live Monochrome Label Preview */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Live Sticker Preview •{" "}
                {LABEL_PAPER_PRESETS.find((p) => p.id === preset)?.shortLabel}
              </span>

              <StickerLabelCard
                storeName={storeHeader}
                productName={garmentName}
                variantLabel={sizeLabel}
                sku={sku}
                barcode={barcode}
                price={effectivePrice}
                showPrice={showPrice}
                preset={preset}
                isPreview
              />

              <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                Printing{" "}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {effectiveQty}
                </span>{" "}
                {effectiveQty === 1 ? "copy" : "copies"} • Code 128
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              Print {effectiveQty} {effectiveQty === 1 ? "Sticker" : "Stickers"}
            </button>
          </div>
        </div>
      </div>

      <BarcodeStickerPrint
        storeName={storeHeader}
        productName={garmentName}
        variantLabel={sizeLabel}
        sku={sku}
        barcode={barcode}
        price={effectivePrice}
        showPrice={showPrice}
        printQty={effectiveQty}
        preset={preset}
      />
    </>
  );
}

export function BarcodeStickerModal({
  isOpen,
  ...props
}: BarcodeStickerModalProps) {
  if (!isOpen) return null;
  return <BarcodeStickerModalContent {...props} />;
}

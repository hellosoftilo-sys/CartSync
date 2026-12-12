"use client";

import React, { useMemo } from "react";
import { Printer, X } from "lucide-react";
import { siteConfig } from "../../../../config/site.config";

export interface BarcodeStickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  variantLabel?: string;
  sku: string;
  barcode: string;
  price: number;
}

function buildBarcodeBars(value: string): number[] {
  const seed = value || "000000000000";
  const bars: number[] = [2, 1, 2]; // start guard
  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    bars.push((code % 3) + 1);
    bars.push(((code >> 2) % 2) + 1);
    bars.push(((code >> 4) % 3) + 1);
    bars.push(1);
  }
  bars.push(2, 1, 2); // end guard
  return bars;
}

export function BarcodeStickerModal({
  isOpen,
  onClose,
  productName,
  variantLabel,
  sku,
  barcode,
  price,
}: BarcodeStickerModalProps) {
  const bars = useMemo(() => buildBarcodeBars(barcode || sku), [barcode, sku]);

  if (!isOpen) return null;

  const totalWidth = bars.reduce((sum, w) => sum + w * 2, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 print:border-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800 print:hidden">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Barcode Sticker Preview
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Label */}
        <div className="my-5 rounded-lg border-2 border-dashed border-slate-300 bg-white p-4 text-center text-slate-900">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            {siteConfig.appName}
          </p>
          <p className="mt-1 truncate text-sm font-bold">{productName}</p>
          {variantLabel && (
            <p className="text-xs text-slate-600">{variantLabel}</p>
          )}

          <div className="my-3 flex justify-center">
            <svg
              viewBox={`0 0 ${totalWidth} 54`}
              className="h-14 w-full max-w-[240px]"
              role="img"
              aria-label={`Barcode ${barcode}`}
            >
              {bars.reduce<{ x: number; nodes: React.ReactNode[] }>(
                (acc, width, idx) => {
                  const pxWidth = width * 2;
                  if (idx % 2 === 0) {
                    acc.nodes.push(
                      <rect
                        key={idx}
                        x={acc.x}
                        y={0}
                        width={pxWidth}
                        height={54}
                        fill="#0f172a"
                      />
                    );
                  }
                  acc.x += pxWidth;
                  return acc;
                },
                { x: 0, nodes: [] }
              ).nodes}
            </svg>
          </div>

          <p className="font-mono text-xs font-semibold tracking-widest text-slate-800">
            {barcode || sku}
          </p>
          <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-xs">
            <span className="font-mono text-slate-500">SKU: {sku}</span>
            <span className="text-sm font-bold text-slate-900">
              ${Number(price || 0).toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 print:hidden">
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
            Print Sticker
          </button>
        </div>
      </div>
    </div>
  );
}

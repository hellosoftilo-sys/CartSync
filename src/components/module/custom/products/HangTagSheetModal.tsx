"use client";

import React from "react";
import { Printer, Tag, X } from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import { PrintPortal } from "../../../shared/PrintPortal";

export interface HangTagItem {
  size: string;
  sku: string;
  barcode: string;
  price: number;
}

export interface HangTagSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  color?: string;
  tags: HangTagItem[];
}

function buildBarcodeBars(value: string): number[] {
  const seed = value || "890000000000";
  const bars: number[] = [2, 1, 2];
  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    bars.push((code % 3) + 1);
    bars.push(((code >> 2) % 2) + 1);
    bars.push(((code >> 4) % 3) + 1);
    bars.push(1);
  }
  bars.push(2, 1, 2);
  return bars;
}

export function HangTagSheetModal({
  isOpen,
  onClose,
  productName,
  color,
  tags,
}: HangTagSheetModalProps) {
  if (!isOpen) return null;

  const sheetGrid = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-3 print:p-4">
      {tags.map((tag) => {
        const bars = buildBarcodeBars(tag.barcode || tag.sku);
        const totalWidth = bars.reduce((sum, w) => sum + w * 2, 0);

        return (
          <div
            key={`${tag.sku}-${tag.size}`}
            className="break-inside-avoid rounded-lg border-2 border-dashed border-slate-300 bg-white p-3.5 text-center text-slate-900"
          >
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
              {siteConfig.appName}
            </p>
            <p className="mt-0.5 truncate text-xs font-bold">{productName}</p>
            <p className="text-[11px] font-medium text-slate-600">
              {[color, tag.size ? `Size: ${tag.size}` : ""]
                .filter(Boolean)
                .join(" • ")}
            </p>

            <div className="my-2 flex justify-center">
              <svg
                viewBox={`0 0 ${totalWidth} 44`}
                className="h-11 w-full max-w-[180px]"
                role="img"
                aria-label={`Barcode ${tag.barcode}`}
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
                          height={44}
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

            <p className="font-mono text-[11px] font-semibold tracking-wider text-slate-800">
              {tag.barcode || tag.sku}
            </p>
            <div className="mt-1.5 flex items-center justify-between border-t border-slate-200 pt-1.5 text-[11px]">
              <span className="font-mono text-slate-500">{tag.sku}</span>
              <span className="font-bold text-slate-900">
                {formatBdt(tag.price)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-[var(--color-primary)]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Hang-Tag Barcode Sheet ({tags.length} size
                {tags.length === 1 ? "" : "s"})
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5">{sheetGrid}</div>

          <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              Print All Hang-Tags
            </button>
          </div>
        </div>
      </div>

      <PrintPortal>{sheetGrid}</PrintPortal>
    </>
  );
}

"use client";

import React, { useMemo } from "react";
import { formatBdt } from "../../../../lib/formatters";
import { PrintPortal } from "../../../shared/PrintPortal";

export type LabelPaperPreset = "38x25" | "50x30" | "a4";

export interface LabelPaperPresetOption {
  id: LabelPaperPreset;
  label: string;
  shortLabel: string;
  description: string;
}

export const LABEL_PAPER_PRESETS: LabelPaperPresetOption[] = [
  {
    id: "38x25",
    label: "38mm × 25mm (Thermal Roll - Standard)",
    shortLabel: "38×25mm Thermal",
    description: "Standard single-column thermal barcode roll",
  },
  {
    id: "50x30",
    label: "50mm × 30mm (Thermal Hang-Tag Roll)",
    shortLabel: "50×30mm Hang-Tag",
    description: "Wide apparel hang-tag thermal roll",
  },
  {
    id: "a4",
    label: "A4 Sticker Sheet (3-Column Grid)",
    shortLabel: "A4 3-Col Sheet",
    description: "Standard A4 pre-cut sticker sheet",
  },
];

// Code 128 bar/space patterns (values 0..106), each 6 widths (bar, space, bar, space, bar, space)
// Pattern 106 (STOP) has 7 widths (ends with 2-module termination bar).
const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
  "211214", "211232", "2331112",
];

const CODE128_START_B = 104;
const CODE128_STOP = 106;

export function encodeCode128B(rawValue: string): {
  modules: number[];
  totalWidth: number;
} {
  const sanitized = (rawValue || "000000000000")
    .split("")
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 127 ? ch : "-";
    })
    .join("");

  const values: number[] = [CODE128_START_B];
  let checksum = CODE128_START_B;

  for (let i = 0; i < sanitized.length; i++) {
    const val = sanitized.charCodeAt(i) - 32;
    values.push(val);
    checksum += val * (i + 1);
  }

  values.push(checksum % 103);
  values.push(CODE128_STOP);

  const modules: number[] = [];
  for (const val of values) {
    const pattern = CODE128_PATTERNS[val] ?? CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i++) {
      modules.push(Number(pattern[i]));
    }
  }

  const totalWidth = modules.reduce((sum, w) => sum + w, 0);
  return { modules, totalWidth };
}

export interface StickerLabelProps {
  storeName: string;
  productName: string;
  variantLabel?: string;
  sku: string;
  barcode: string;
  price: number;
  showPrice: boolean;
  preset: LabelPaperPreset;
  isPreview?: boolean;
}

export function StickerLabelCard({
  storeName,
  productName,
  variantLabel,
  sku,
  barcode,
  price,
  showPrice,
  preset,
  isPreview = false,
}: StickerLabelProps) {
  const codeValue = barcode || sku || "000000000000";
  const { modules, totalWidth } = useMemo(
    () => encodeCode128B(codeValue),
    [codeValue]
  );

  const quietZone = 8;
  const svgWidth = totalWidth + quietZone * 2;
  const barHeight = preset === "38x25" ? 28 : 34;

  const bars = useMemo(() => {
    const nodes: React.ReactNode[] = [];
    let x = quietZone;
    for (let i = 0; i < modules.length; i++) {
      const w = modules[i];
      if (i % 2 === 0) {
        nodes.push(
          <rect
            key={i}
            x={x}
            y={0}
            width={w}
            height={barHeight}
            fill="#000000"
          />
        );
      }
      x += w;
    }
    return nodes;
  }, [modules, barHeight]);

  const isCompact = preset === "38x25";

  const sizeClass = isPreview
    ? preset === "38x25"
      ? "w-[228px] min-h-[150px] p-2.5"
      : preset === "50x30"
        ? "w-[280px] min-h-[168px] p-3"
        : "w-[240px] min-h-[158px] p-3"
    : preset === "38x25"
      ? "w-[38mm] h-[25mm] px-[2mm] py-[1.4mm]"
      : preset === "50x30"
        ? "w-[50mm] h-[30mm] px-[2.5mm] py-[1.8mm]"
        : "w-full min-h-[34mm] p-[2.5mm]";

  return (
    <div
      className={`box-border flex flex-col justify-between overflow-hidden bg-white text-black ${
        isPreview
          ? "mx-auto rounded-lg border-2 border-dashed border-slate-300 shadow-xs"
          : preset === "a4"
            ? "border border-dashed border-slate-400"
            : ""
      } ${sizeClass}`}
    >
      {/* Header: Store Name & Garment Title */}
      <div className="text-center leading-tight">
        {storeName.trim() && (
          <p
            className={`truncate font-extrabold uppercase tracking-[0.12em] text-black ${
              isCompact && !isPreview ? "text-[6.5pt]" : "text-[8pt]"
            }`}
          >
            {storeName}
          </p>
        )}
        <p
          className={`mt-0.5 truncate font-bold text-black ${
            isCompact && !isPreview ? "text-[7.5pt]" : "text-[9pt]"
          }`}
        >
          {productName || "Unnamed Garment"}
        </p>
      </div>

      {/* Meta Row: Size Pill & Price */}
      {(variantLabel || showPrice) && (
        <div className="my-0.5 flex items-center justify-center gap-1.5">
          {variantLabel && (
            <span
              className={`inline-block max-w-[65%] truncate rounded-full border border-black bg-black px-2 py-[1px] font-bold uppercase tracking-wide text-white ${
                isCompact && !isPreview ? "text-[6pt]" : "text-[7.5pt]"
              }`}
            >
              {variantLabel}
            </span>
          )}
          {showPrice && (
            <span
              className={`font-extrabold tabular-nums text-black ${
                isCompact && !isPreview ? "text-[8pt]" : "text-[9.5pt]"
              }`}
            >
              {formatBdt(price || 0)}
            </span>
          )}
        </div>
      )}

      {/* Code 128 Barcode SVG */}
      <div className="flex flex-col items-center">
        <svg
          viewBox={`0 0 ${svgWidth} ${barHeight}`}
          className={`w-full ${
            isPreview
              ? isCompact
                ? "h-10"
                : "h-12"
              : isCompact
                ? "h-[8.5mm]"
                : "h-[11mm]"
          }`}
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          role="img"
          aria-label={`Code 128 Barcode ${codeValue}`}
        >
          <rect x={0} y={0} width={svgWidth} height={barHeight} fill="#ffffff" />
          {bars}
        </svg>

        <div
          className={`mt-0.5 flex w-full items-center justify-between gap-1 font-mono font-semibold text-black ${
            isCompact && !isPreview ? "text-[5.5pt]" : "text-[7pt]"
          }`}
        >
          <span className="truncate">{codeValue}</span>
          {sku && sku !== codeValue && (
            <span className="truncate text-black/80">{sku}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export interface BarcodeStickerPrintProps {
  storeName: string;
  productName: string;
  variantLabel?: string;
  sku: string;
  barcode: string;
  price: number;
  showPrice: boolean;
  printQty: number;
  preset: LabelPaperPreset;
}

export function BarcodeStickerPrint({
  storeName,
  productName,
  variantLabel,
  sku,
  barcode,
  price,
  showPrice,
  printQty,
  preset,
}: BarcodeStickerPrintProps) {
  const safeQty = Math.max(1, Math.min(500, Math.floor(printQty || 1)));

  const pageCss =
    preset === "38x25"
      ? "@page { size: 38mm 25mm; margin: 0; }"
      : preset === "50x30"
        ? "@page { size: 50mm 30mm; margin: 0; }"
        : "@page { size: A4 portrait; margin: 10mm; }";

  return (
    <PrintPortal>
      <style>{`
        @media print {
          ${pageCss}
        }
      `}</style>

      {preset === "a4" ? (
        <div className="grid grid-cols-3 gap-[4mm] bg-white p-0 text-black">
          {Array.from({ length: safeQty }).map((_, idx) => (
            <div
              key={idx}
              style={{ breakInside: "avoid", pageBreakInside: "avoid" }}
            >
              <StickerLabelCard
                storeName={storeName}
                productName={productName}
                variantLabel={variantLabel}
                sku={sku}
                barcode={barcode}
                price={price}
                showPrice={showPrice}
                preset={preset}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white text-black">
          {Array.from({ length: safeQty }).map((_, idx) => {
            const isLast = idx === safeQty - 1;
            return (
              <div
                key={idx}
                style={{
                  width: preset === "38x25" ? "38mm" : "50mm",
                  height: preset === "38x25" ? "25mm" : "30mm",
                  breakAfter: isLast ? "auto" : "page",
                  pageBreakAfter: isLast ? "auto" : "always",
                }}
              >
                <StickerLabelCard
                  storeName={storeName}
                  productName={productName}
                  variantLabel={variantLabel}
                  sku={sku}
                  barcode={barcode}
                  price={price}
                  showPrice={showPrice}
                  preset={preset}
                />
              </div>
            );
          })}
        </div>
      )}
    </PrintPortal>
  );
}

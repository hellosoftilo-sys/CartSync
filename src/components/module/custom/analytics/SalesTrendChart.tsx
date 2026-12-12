"use client";

import React, { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import type {
  AnalyticsRange,
  IDailySalesPoint,
} from "../../../../services/commerce/analytics.service";

export interface SalesTrendChartProps {
  data: IDailySalesPoint[];
  range: AnalyticsRange;
}

function formatShortDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatCompactBdt(value: number): string {
  if (value >= 1_000_000) {
    return `৳${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `৳${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  }
  return `৳${Math.round(value)}`;
}

export function SalesTrendChart({ data, range }: SalesTrendChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const { maxVal, hasSales, yTicks } = useMemo(() => {
    let peak = 0;
    let total = 0;
    for (const point of data) {
      const pointPeak = Math.max(point.pos, point.online);
      if (pointPeak > peak) peak = pointPeak;
      total += point.pos + point.online;
    }

    const safeMax = peak > 0 ? Math.ceil((peak * 1.15) / 100) * 100 : 1000;
    const ticks = [safeMax, Math.round(safeMax * 0.5), 0];

    return {
      maxVal: safeMax,
      hasSales: total > 0,
      yTicks: ticks,
    };
  }, [data]);

  const labelStep = range === "30d" ? 5 : 1;

  if (data.length === 0 || !hasSales) {
    return (
      <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-center dark:border-slate-800 dark:bg-slate-950/40">
        <BarChart3 className="h-8 w-8 text-slate-300 dark:text-slate-600" />
        <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          No sales recorded in this period
        </p>
        <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
          POS and Online orders will appear here once completed.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-primary)]" />
          POS Sales
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
          Online Sales
        </span>
      </div>

      <div className="relative flex h-64 gap-3 pt-4">
        {/* Y-Axis Ticks */}
        <div className="flex flex-col justify-between pb-6 text-right text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {yTicks.map((tick) => (
            <span key={tick} className="leading-none">
              {formatCompactBdt(tick)}
            </span>
          ))}
        </div>

        {/* Plot Area */}
        <div className="relative flex-1">
          {/* Horizontal gridlines */}
          <div className="pointer-events-none absolute inset-0 bottom-6 flex flex-col justify-between">
            {yTicks.map((tick) => (
              <div
                key={tick}
                className="w-full border-t border-dashed border-slate-200 dark:border-slate-800"
              />
            ))}
          </div>

          {/* Bars */}
          <div className="relative flex h-full items-end gap-1 pb-6 sm:gap-2">
            {data.map((point, idx) => {
              const posHeightPct =
                maxVal > 0 ? Math.max((point.pos / maxVal) * 100, point.pos > 0 ? 3 : 0) : 0;
              const onlineHeightPct =
                maxVal > 0
                  ? Math.max((point.online / maxVal) * 100, point.online > 0 ? 3 : 0)
                  : 0;
              const isHovered = hoveredIndex === idx;
              const showLabel =
                data.length <= 10 ||
                idx === 0 ||
                idx === data.length - 1 ||
                idx % labelStep === 0;

              return (
                <div
                  key={point.date}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end"
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                >
                  {/* Hover Tooltip */}
                  {isHovered && (
                    <div className="pointer-events-none absolute -top-2 z-20 -translate-y-full whitespace-nowrap rounded-lg border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-[11px] text-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
                      <p className="font-semibold text-slate-200">
                        {formatShortDate(point.date)}
                      </p>
                      <p className="mt-0.5 text-slate-300">
                        POS:{" "}
                        <span className="font-semibold text-white">
                          {formatBdt(point.pos)}
                        </span>
                      </p>
                      <p className="text-emerald-300">
                        Online:{" "}
                        <span className="font-semibold text-emerald-200">
                          {formatBdt(point.online)}
                        </span>
                      </p>
                    </div>
                  )}

                  {/* Grouped Bars */}
                  <div
                    className={`flex h-full w-full items-end justify-center gap-0.5 rounded-t-md px-0.5 transition-colors sm:gap-1 ${
                      isHovered ? "bg-slate-100/80 dark:bg-slate-800/40" : ""
                    }`}
                  >
                    <div
                      style={{ height: `${posHeightPct}%` }}
                      className="w-full max-w-[18px] rounded-t-sm bg-[var(--color-primary)] transition-all duration-300"
                      title={`POS: ${formatBdt(point.pos)}`}
                    />
                    <div
                      style={{ height: `${onlineHeightPct}%` }}
                      className="w-full max-w-[18px] rounded-t-sm bg-emerald-500 transition-all duration-300"
                      title={`Online: ${formatBdt(point.online)}`}
                    />
                  </div>

                  {/* X-Axis Label */}
                  <span className="absolute -bottom-5 whitespace-nowrap text-[10px] font-medium text-slate-400 dark:text-slate-500">
                    {showLabel ? formatShortDate(point.date) : ""}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Inbox, Search } from "lucide-react";

export interface IDataTableColumn<T> {
  header: string;
  accessorKey?: keyof T;
  cell?: (row: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: IDataTableColumn<T>[];
  getRowKey: (row: T, index: number) => string;
  isLoading?: boolean;
  skeletonRows?: number;
  // Search
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  debounceMs?: number;
  // Filter slot & toolbar actions
  filters?: React.ReactNode;
  toolbarActions?: React.ReactNode;
  // Pagination
  page?: number;
  limit?: number;
  total?: number;
  onPageChange?: (page: number) => void;
  // Empty state
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

const buildPageNumbers = (current: number, totalPages: number): (number | "...")[] => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | "...")[] = [1];
  if (current > 3) pages.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  for (let p = start; p <= end; p++) pages.push(p);
  if (current < totalPages - 2) pages.push("...");
  pages.push(totalPages);
  return pages;
};

export function DataTable<T>({
  data,
  columns,
  getRowKey,
  isLoading = false,
  skeletonRows = 5,
  searchValue = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  debounceMs = 350,
  filters,
  toolbarActions,
  page = 1,
  limit = 10,
  total,
  onPageChange,
  emptyTitle = "No data found",
  emptyDescription = "Try adjusting your search or filter criteria.",
  emptyAction,
}: DataTableProps<T>) {
  const [localSearch, setLocalSearch] = useState(searchValue);
  const debounceTimerRef = useRef<number | null>(null);

  const handleSearchInputChange = (value: string) => {
    setLocalSearch(value);
    if (!onSearchChange) return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      onSearchChange(value);
    }, debounceMs);
  };

  const effectiveTotal = total ?? data.length;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / Math.max(1, limit)));
  const pageNumbers = useMemo(
    () => buildPageNumbers(page, totalPages),
    [page, totalPages]
  );

  const startItem = effectiveTotal === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(effectiveTotal, page * limit);

  return (
    <div className="max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {(onSearchChange || filters || toolbarActions) && (
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            {onSearchChange && (
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => handleSearchInputChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}
            {filters}
          </div>
          {toolbarActions && (
            <div className="flex items-center gap-2">{toolbarActions}</div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              {columns.map((col, idx) => (
                <th
                  key={`${col.header}-${idx}`}
                  scope="col"
                  className={`px-4 py-3 ${col.headerClassName ?? ""}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {isLoading ? (
              Array.from({ length: skeletonRows }).map((_, rowIdx) => (
                <tr key={`skeleton-${rowIdx}`} className="animate-pulse">
                  {columns.map((col, colIdx) => (
                    <td
                      key={`skeleton-${rowIdx}-${colIdx}`}
                      className={`px-4 py-3.5 ${col.className ?? ""}`}
                    >
                      <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center">
                  <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
                      <Inbox className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {emptyTitle}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {emptyDescription}
                    </p>
                    {emptyAction && <div className="mt-2">{emptyAction}</div>}
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, rowIdx) => (
                <tr
                  key={getRowKey(row, rowIdx)}
                  className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                >
                  {columns.map((col, colIdx) => {
                    const value = col.cell
                      ? col.cell(row)
                      : col.accessorKey
                      ? (row[col.accessorKey] as React.ReactNode)
                      : null;

                    return (
                      <td
                        key={`cell-${rowIdx}-${colIdx}`}
                        className={`px-4 py-3.5 text-slate-700 dark:text-slate-300 ${
                          col.className ?? ""
                        }`}
                      >
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {onPageChange && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row dark:border-slate-800 dark:text-slate-400">
          <p>
            Showing <span className="font-semibold text-slate-900 dark:text-slate-100">{startItem}</span>
            {" "}to{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">{endItem}</span>
            {" "}of{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-100">{effectiveTotal}</span>
            {" "}results
          </p>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1 || isLoading}
              aria-label="Previous page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>

            {pageNumbers.map((item, idx) =>
              item === "..." ? (
                <span key={`ellipsis-${idx}`} className="px-2 text-slate-400">
                  ...
                </span>
              ) : (
                <button
                  key={`page-${item}`}
                  type="button"
                  onClick={() => onPageChange(item)}
                  disabled={isLoading}
                  aria-current={item === page ? "page" : undefined}
                  className={`h-8 min-w-8 rounded-lg px-2 font-medium transition-colors ${
                    item === page
                      ? "bg-[var(--color-primary)] text-white"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages || isLoading}
              aria-label="Next page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

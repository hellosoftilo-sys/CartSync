"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Loader2,
  PackageCheck,
  Search,
  Settings,
  Tag,
  TrendingDown,
  X,
} from "lucide-react";
import { useBranch } from "../../../../context/BranchContext";
import { formatBdt } from "../../../../lib/formatters";
import type { IBranch } from "../../../../services/commerce/branch.service";
import type { ICategory } from "../../../../services/commerce/catalog.service";
import {
  getDeadStockAction,
  runDeadStockAlertCheckAction,
  type DeadStockDays,
  type DeadStockScope,
  type IDeadStockItem,
  type IDeadStockResponse,
} from "../../../../services/commerce/dead-stock.service";
import {
  CACHE_KEYS,
  DEFAULT_STALE_TIMES,
  fetchWithCache,
  getCachedData,
  invalidateCache,
  isCacheStale,
  seedCacheIfStale,
} from "../../../../lib/client-cache";
import { ProductThumbnail } from "../../../common/ProductThumbnail";
import { usePermission } from "../../../shared/PermissionProvider";

const QuickDiscountModal = dynamic(
  () => import("./QuickDiscountModal").then((m) => m.QuickDiscountModal),
  { ssr: false }
);

const WINDOW_OPTIONS: Array<{ value: DeadStockDays; label: string }> = [
  { value: 30, label: "1 Month (30d)" },
  { value: 60, label: "2 Months (60d)" },
  { value: 90, label: "3 Months (90d)" },
];

const SCOPE_OPTIONS: Array<{ value: DeadStockScope; label: string }> = [
  { value: "VARIANT", label: "By Variant (Size/Color)" },
  { value: "PRODUCT", label: "Entire Product Unsold" },
];

export interface DeadStockReportProps {
  initialData: IDeadStockResponse;
  initialDays: DeadStockDays;
  categories: ICategory[];
  initialBranches?: IBranch[];
  loadError?: string | null;
}

export function DeadStockReport({
  initialData,
  initialDays,
  categories,
  initialBranches = [],
  loadError = null,
}: DeadStockReportProps) {
  const { hasPermission, isSuperAdmin } = usePermission();
  const { branches: contextBranches } = useBranch();
  const branches =
    contextBranches.length > 0 ? contextBranches : initialBranches;

  const canQuickDiscount =
    isSuperAdmin ||
    hasPermission("inventory.manage") ||
    hasPermission("products.manage") ||
    hasPermission("inventory.update");
  const canManageSettings = isSuperAdmin || hasPermission("settings.manage");

  const [days, setDays] = useState<DeadStockDays>(initialDays);
  const [scope, setScope] = useState<DeadStockScope>("VARIANT");
  const [categoryId, setCategoryId] = useState<string>("ALL");
  const [branchId, setBranchId] = useState<string>("ALL");
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(initialData.meta.page || 1);

  const cachedCategories = useMemo(() => {
    const cached = getCachedData<ICategory[]>(CACHE_KEYS.categories);
    if (cached && cached.length > 0) return cached;
    return categories;
  }, [categories]);

  const initialCacheKey = CACHE_KEYS.deadStock(
    `${initialDays}:VARIANT:ALL:ALL::1`
  );
  const [data, setData] = useState<IDeadStockResponse>(() => {
    const cached = getCachedData<IDeadStockResponse>(initialCacheKey);
    return cached ?? initialData;
  });

  useEffect(() => {
    if (categories.length > 0) {
      seedCacheIfStale(
        CACHE_KEYS.categories,
        categories,
        DEFAULT_STALE_TIMES.master
      );
    }
    seedCacheIfStale(
      initialCacheKey,
      initialData,
      DEFAULT_STALE_TIMES.operational
    );
  }, [categories, initialCacheKey, initialData]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(loadError);

  const [isRunningCheck, setIsRunningCheck] = useState<boolean>(false);
  const [discountItem, setDiscountItem] = useState<IDeadStockItem | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isFirstRender = useRef(true);

  const showToast = useCallback(
    (next: { type: "success" | "error"; text: string }) => {
      setToast(next);
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchInput.trim()) {
          setPage(1);
        }
        return searchInput.trim();
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch dead-stock data whenever filters or page change
  useEffect(() => {
    const queryKey = CACHE_KEYS.deadStock(
      `${days}:${scope}:${categoryId}:${branchId}:${debouncedSearch}:${page}`
    );

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    let cancelled = false;
    const cached = getCachedData<IDeadStockResponse>(queryKey);
    if (cached) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setData(cached);
        setFetchError(null);
      });
      if (!isCacheStale(queryKey, DEFAULT_STALE_TIMES.operational)) {
        return () => {
          cancelled = true;
        };
      }
    }

    const fetchReport = async () => {
      if (!cached) {
        setIsLoading(true);
      }
      setFetchError(null);
      try {
        const fresh = await fetchWithCache<IDeadStockResponse>(
          queryKey,
          async () => {
            const res = await getDeadStockAction({
              days,
              scope,
              categoryId,
              branchId,
              search: debouncedSearch,
              page,
              limit: 20,
            });
            if (res.success && res.data) return res.data;
            throw new Error(res.message || "Failed to load dead-stock report.");
          },
          { staleTime: DEFAULT_STALE_TIMES.operational, force: true }
        );

        if (!cancelled && fresh) {
          setData(fresh);
        }
      } catch (err) {
        if (!cancelled && !cached) {
          setFetchError(
            err instanceof Error
              ? err.message
              : "Network error while loading dead-stock report."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void fetchReport();
    return () => {
      cancelled = true;
    };
  }, [days, scope, categoryId, branchId, debouncedSearch, page]);

  const handleRunAlertCheck = async () => {
    setIsRunningCheck(true);
    try {
      const res = await runDeadStockAlertCheckAction();
      if (res.success) {
        showToast({
          type: "success",
          text:
            res.message ||
            "Dead-stock alert check completed. Notifications updated.",
        });
        window.dispatchEvent(new Event("notifications-refresh"));
      } else {
        showToast({
          type: "error",
          text: res.message || "Failed to run dead-stock alert check.",
        });
      }
    } catch {
      showToast({
        type: "error",
        text: "Network error while running alert check.",
      });
    } finally {
      setIsRunningCheck(false);
    }
  };

  const handleDiscountSuccess = useCallback(
    ({
      variantId,
      discountPrice,
    }: {
      variantId: string;
      discountPrice: number | null;
    }) => {
      setData((prev) => ({
        ...prev,
        items: prev.items.map((row) =>
          row.variantId === variantId ? { ...row, discountPrice } : row
        ),
      }));
      invalidateCache("dead-stock:");
      invalidateCache(CACHE_KEYS.products);
      invalidateCache("pos:products:");
    },
    []
  );

  const formatLastSold = (iso: string | null) => {
    if (!iso) return null;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const { summary, items, meta } = data;
  const totalPages = Math.max(1, meta.totalPages || 1);

  return (
    <div className="space-y-6">
      {/* Floating Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg transition-all ${
            toast.type === "success"
              ? "border-emerald-200 bg-white text-emerald-800 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-emerald-300"
              : "border-rose-200 bg-white text-rose-800 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-300"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* A. Header & Action Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
            Dead-Stock &amp; Slow-Moving Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Identify unsold stock and recover trapped capital
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRunAlertCheck}
            disabled={isRunningCheck}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isRunningCheck ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BellRing className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            )}
            Run Alert Check
          </button>

          {canManageSettings && (
            <Link
              href="/admin/settings#dead-stock-settings"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              Alert Settings
            </Link>
          )}
        </div>
      </div>

      {/* B. 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Blocked Capital */}
        <div className="rounded-xl border border-amber-200/80 bg-white p-5 shadow-2xs dark:border-amber-900/40 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Blocked Capital (Cost Value)
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3" />
              Trapped Cash
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatBdt(summary.totalBlockedCapital)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Inventory cost tied up in unsold stock
          </p>
        </div>

        {/* Card 2: Unsold Items Count */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Unsold Items Count
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Layers className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {summary.totalUnsoldItems.toLocaleString()}{" "}
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              items
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.totalBlockedUnits.toLocaleString()} units in stock
          </p>
        </div>

        {/* Card 3: Potential Retail Value */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Potential Retail Value
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <TrendingDown className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatBdt(summary.potentialRetailValue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Recoverable revenue at current retail
          </p>
        </div>

        {/* Card 4: Active Window */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Window
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400">
              <Clock className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Last {summary.thresholdDays} Days
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            0 completed sales in this window
          </p>
        </div>
      </div>

      {/* C. Filter & View Controls Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Segmented Time Window + Scope Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Time Window Tabs */}
            <div
              role="group"
              aria-label="Time window"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950"
            >
              {WINDOW_OPTIONS.map((opt) => {
                const active = days === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      if (days !== opt.value) {
                        setDays(opt.value);
                        setPage(1);
                      }
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Scope Toggle */}
            <div
              role="group"
              aria-label="Analysis scope"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950"
            >
              {SCOPE_OPTIONS.map((opt) => {
                const active = scope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      if (scope !== opt.value) {
                        setScope(opt.value);
                        setPage(1);
                      }
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dropdowns & Search */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Category Filter */}
            <select
              aria-label="Filter by category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ALL">All Categories</option>
              {cachedCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            {/* Branch Filter (only when multiple branches exist) */}
            {branches.length > 1 && (
              <select
                aria-label="Filter by branch"
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="ALL">All Branches</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            )}

            {/* Debounced Search */}
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search product, SKU, barcode..."
                aria-label="Search dead stock"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {fetchError}
        </div>
      )}

      {/* D. Dead-Stock Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {isLoading ? (
          <div className="divide-y divide-slate-100 p-4 dark:divide-slate-800">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-44 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
                <div className="h-4 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-6 w-24 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <PackageCheck className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
              All clear!
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              No dead stock found for the last {days} days — your inventory is
              moving well!
            </p>
          </div>
        ) : (
          <>
          {/* Mobile Dead-Stock Cards (< md) */}
          <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
            {items.map((item) => {
              const formattedLastSold = formatLastSold(item.lastSoldAt);
              return (
                <div
                  key={`${item.productId}-${item.variantId ?? "prod"}`}
                  className="space-y-2.5 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {item.productName}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.size ? `Size ${item.size}` : "All Sizes"} •{" "}
                        <span className="font-mono">{item.sku || "—"}</span>
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                      {item.daysUnsold}d unsold
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/50">
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">Stock</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {item.stockQty}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">Blocked</p>
                      <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        {formatBdt(item.blockedCapital)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">Price</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {formatBdt(item.sellingPrice)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      {formattedLastSold ? `Last sold ${formattedLastSold}` : "Never Sold"}
                    </span>
                    {scope === "VARIANT" && canQuickDiscount && item.variantId && (
                      <button
                        type="button"
                        onClick={() => setDiscountItem(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Tag className="h-3.5 w-3.5" />
                        Quick Discount
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-4 py-3">Product &amp; Variant</th>
                  <th className="px-4 py-3 text-right">In Stock</th>
                  <th className="px-4 py-3">Unit Cost / Price</th>
                  <th className="px-4 py-3 text-right">Blocked Capital</th>
                  <th className="px-4 py-3">Unsold Duration</th>
                  {scope === "VARIANT" && canQuickDiscount && (
                    <th className="px-4 py-3 text-right">Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const hasDiscount =
                    item.discountPrice !== null &&
                    item.discountPrice !== undefined &&
                    item.discountPrice > 0 &&
                    item.discountPrice < item.sellingPrice;
                  const formattedLastSold = formatLastSold(item.lastSoldAt);
                  const rowKey = item.variantId
                    ? `${item.productId}-${item.variantId}`
                    : `${item.productId}-${item.sku}`;

                  return (
                    <tr
                      key={rowKey}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      {/* 1. Product & Variant */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                            <ProductThumbnail
                              src={item.thumbnailUrl}
                              alt={item.productName}
                              size={40}
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                                {item.productName}
                              </span>
                              {item.variantName && (
                                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {item.variantName}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono text-[11px]">
                                SKU: {item.sku || "—"}
                              </span>
                              {item.categoryName && (
                                <>
                                  <span>·</span>
                                  <span>{item.categoryName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. In Stock */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.stockQty.toLocaleString()}
                        </span>{" "}
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          pcs
                        </span>
                      </td>

                      {/* 3. Unit Cost / Price */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            Cost:{" "}
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {formatBdt(item.costPrice)}
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-500 dark:text-slate-400">
                              Retail:
                            </span>
                            {hasDiscount ? (
                              <>
                                <span className="text-slate-400 line-through">
                                  {formatBdt(item.sellingPrice)}
                                </span>
                                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  {formatBdt(item.discountPrice)}
                                </span>
                              </>
                            ) : (
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {formatBdt(item.sellingPrice)}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 4. Blocked Capital */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {formatBdt(item.blockedCapital)}
                        </span>
                      </td>

                      {/* 5. Unsold Duration */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                            {item.daysUnsold} days
                          </span>
                          {formattedLastSold ? (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Last sold {formattedLastSold}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                              Never Sold
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 6. Action */}
                      {scope === "VARIANT" && canQuickDiscount && (
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {item.variantId ? (
                            <button
                              type="button"
                              onClick={() => setDiscountItem(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-[var(--color-primary)]"
                            >
                              <Tag className="h-3.5 w-3.5" />
                              Quick Discount
                            </button>
                          ) : null}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination */}
        {items.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:flex-row dark:border-slate-800 dark:text-slate-400">
            <span>
              Showing page{" "}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {meta.page}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {totalPages}
              </strong>{" "}
              ({meta.total.toLocaleString()} total)
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick-Discount Modal */}
      {discountItem && (
        <QuickDiscountModal
          key={discountItem.variantId ?? "closed"}
          item={discountItem}
          isOpen={true}
          onClose={() => setDiscountItem(null)}
          onSuccess={handleDiscountSuccess}
          onNotify={showToast}
        />
      )}
    </div>
  );
}

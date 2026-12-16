"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Building2,
  Megaphone,
  MonitorSmartphone,
  PackagePlus,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { PwaInstallPrompt } from "../../../PwaInstallPrompt";
import { useBranch } from "../../../../context/BranchContext";
import { formatBdt } from "../../../../lib/formatters";
import {
  getAnalyticsOverviewAction,
  type AnalyticsRange,
  type IAnalyticsOverview,
} from "../../../../services/commerce/analytics.service";
import type { OrderStatus } from "../../../../services/commerce/order.service";
import {
  CACHE_KEYS,
  DEFAULT_STALE_TIMES,
  fetchWithCache,
  getCachedData,
  isCacheStale,
  seedCacheIfStale,
} from "../../../../lib/client-cache";
import { usePermission } from "../../../shared/PermissionProvider";

const SalesTrendChart = dynamic(
  () => import("./SalesTrendChart").then((m) => m.SalesTrendChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800" />
    ),
  }
);

export interface StoreOverviewDashboardProps {
  initialData: IAnalyticsOverview | null;
  initialError?: string | null;
}

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
];

const EMPTY_OVERVIEW: IAnalyticsOverview = {
  kpis: {
    combinedRevenue: 0,
    posRevenue: 0,
    onlineRevenue: 0,
    grossProfit: 0,
    totalOrdersCount: 0,
    posOrdersCount: 0,
    onlineOrdersCount: 0,
    pendingOnlineOrdersCount: 0,
    lowStockItemsCount: 0,
    totalCustomerDue: 0,
  },
  dailySalesTrend: [],
  topSellingVariants: [],
  recentOrders: [],
  lowStockItems: [],
};

function getStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case "COMPLETED":
    case "DELIVERED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30";
    case "PENDING":
      return "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30";
    case "CONFIRMED":
    case "PACKED":
    case "SHIPPED":
      return "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-500/30";
    case "CANCELLED":
    case "RETURNED":
    case "REFUNDED":
      return "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700";
  }
}

export function StoreOverviewDashboard({
  initialData,
  initialError = null,
}: StoreOverviewDashboardProps) {
  const { selectedBranchId, selectedBranch } = useBranch();
  const { hasPermission } = usePermission();
  const canViewProfit = hasPermission("analytics.view_profit");
  const [range, setRange] = useState<AnalyticsRange>("7d");
  const initialCacheKey = CACHE_KEYS.analytics("ALL", "7d");
  const [data, setData] = useState<IAnalyticsOverview>(() => {
    const cached = getCachedData<IAnalyticsOverview>(initialCacheKey);
    if (cached) return cached;
    return initialData ?? EMPTY_OVERVIEW;
  });

  useEffect(() => {
    if (initialData) {
      seedCacheIfStale(
        initialCacheKey,
        initialData,
        DEFAULT_STALE_TIMES.operational
      );
    }
  }, [initialCacheKey, initialData]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const isFirstRender = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const cacheKey = CACHE_KEYS.analytics(selectedBranchId, range);
    if (isFirstRender.current) {
      isFirstRender.current = false;
      if (selectedBranchId === "ALL" && range === "7d" && initialData) {
        return;
      }
    }

    const cached = getCachedData<IAnalyticsOverview>(cacheKey);
    const currentRequestId = ++requestIdRef.current;

    if (cached) {
      Promise.resolve().then(() => {
        if (requestIdRef.current !== currentRequestId) return;
        setData(cached);
        setError(null);
      });
      if (!isCacheStale(cacheKey, DEFAULT_STALE_TIMES.operational)) {
        return;
      }
    } else {
      Promise.resolve().then(() => {
        if (requestIdRef.current !== currentRequestId) return;
        setIsLoading(true);
        setError(null);
      });
    }

    fetchWithCache<IAnalyticsOverview>(
      cacheKey,
      async () => {
        const res = await getAnalyticsOverviewAction({
          branchId: selectedBranchId,
          range,
        });
        if (res.success && res.data) return res.data;
        throw new Error(res.message || "Failed to load analytics overview");
      },
      { staleTime: DEFAULT_STALE_TIMES.operational, force: true }
    )
      .then((fresh) => {
        if (requestIdRef.current !== currentRequestId) return;
        if (fresh) {
          setData(fresh);
        }
      })
      .catch((err: unknown) => {
        if (requestIdRef.current !== currentRequestId) return;
        if (!cached) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to reach analytics service."
          );
        }
      })
      .finally(() => {
        if (requestIdRef.current === currentRequestId) {
          setIsLoading(false);
        }
      });
  }, [selectedBranchId, range, initialData]);

  const { kpis, dailySalesTrend, topSellingVariants, recentOrders, lowStockItems } =
    data;

  const profitMarginPct =
    kpis.combinedRevenue > 0
      ? ((kpis.grossProfit / kpis.combinedRevenue) * 100).toFixed(1)
      : "0.0";

  const latestOrders = recentOrders.slice(0, 5);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Mobile PWA Install Prompt */}
      <div className="lg:hidden">
        <PwaInstallPrompt variant="banner" />
      </div>

      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
              Store Overview
            </h1>
            <span className="hidden items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600 lg:inline-flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <Building2 className="h-3 w-3 text-[var(--color-primary)]" />
              {selectedBranch ? selectedBranch.name : "All Branches"}
            </span>
            {isLoading && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                <RefreshCw className="h-3 w-3 animate-spin" />
                Updating
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 sm:mt-1 sm:text-sm dark:text-slate-400">
            Real-time POS &amp; Online storefront performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Range Selector Pills */}
          <div
            role="group"
            aria-label="Date range"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            {RANGE_OPTIONS.map((option) => {
              const active = range === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setRange(option.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                    active
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <Link
            href="/dashboard/inventory"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 lg:inline-flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <PackagePlus className="h-3.5 w-3.5" />
            + Stock-In
          </Link>

          <Link
            href="/pos"
            style={{ backgroundColor: "var(--color-primary)" }}
            className="hidden items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90 lg:inline-flex"
          >
            <MonitorSmartphone className="h-3.5 w-3.5" />
            Open POS Terminal
          </Link>
        </div>
      </div>

      {/* Horizontal Quick Actions Bar (Mobile & Tablet) */}
      <div className="no-scrollbar -mx-3.5 flex items-center gap-2 overflow-x-auto px-3.5 py-0.5 lg:hidden">
        <Link
          href="/pos"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--color-primary)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs active:scale-[0.97] transition-transform"
        >
          <MonitorSmartphone className="h-3.5 w-3.5" />
          Open POS
        </Link>
        <Link
          href="/dashboard/products/new"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs active:scale-[0.97] transition-transform dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <PackagePlus className="h-3.5 w-3.5 text-blue-600" />
          + Add Product
        </Link>
        <Link
          href="/dashboard/cash-register"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs active:scale-[0.97] transition-transform dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <Wallet className="h-3.5 w-3.5 text-emerald-600" />
          Record Expense
        </Link>
        <Link
          href="/dashboard/campaigns"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs active:scale-[0.97] transition-transform dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <Megaphone className="h-3.5 w-3.5 text-pink-600" />
          Send WhatsApp Offer
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          {error}
        </div>
      )}

      {/* 2. Primary Business KPI Cards */}
      {isLoading ? (
        <div
          className={`grid grid-cols-2 gap-2.5 sm:gap-4 ${
            canViewProfit ? "xl:grid-cols-4" : "xl:grid-cols-3"
          }`}
        >
          {Array.from({ length: canViewProfit ? 4 : 3 }).map((_, idx) => (
            <div
              key={idx}
              className="animate-pulse rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:rounded-xl sm:p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-8 w-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
              </div>
              <div className="mt-3 h-6 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-2.5 h-3.5 w-28 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ))}
        </div>
      ) : (
      <div
        className={`grid grid-cols-2 gap-2.5 sm:gap-4 ${
          canViewProfit ? "xl:grid-cols-4" : "xl:grid-cols-3"
        }`}
      >
        {/* Card 1: Total Revenue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs active:scale-[0.98] transition-transform sm:rounded-xl sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-1">
            <p className="truncate text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">
              Total Revenue
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)] sm:h-9 sm:w-9">
              <Banknote className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 truncate text-lg font-bold tracking-tight tabular-nums text-slate-900 sm:mt-3 sm:text-2xl dark:text-slate-100">
            {formatBdt(kpis.combinedRevenue)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] font-medium sm:mt-3 sm:gap-2 sm:text-[11px]">
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-700 sm:px-2 dark:bg-slate-800 dark:text-slate-300">
              POS: {formatBdt(kpis.posRevenue)}
            </span>
            <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-emerald-700 sm:px-2 dark:bg-emerald-950/60 dark:text-emerald-300">
              Web: {formatBdt(kpis.onlineRevenue)}
            </span>
          </div>
        </div>

        {/* Card 2: Estimated Profit */}
        {canViewProfit && (
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs active:scale-[0.98] transition-transform sm:rounded-xl sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">
                Net Profit
              </p>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 sm:h-9 sm:w-9 dark:text-emerald-400">
                <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 truncate text-lg font-bold tracking-tight tabular-nums text-slate-900 sm:mt-3 sm:text-2xl dark:text-slate-100">
              {formatBdt(kpis.grossProfit)}
            </p>
            <div className="mt-2 flex items-center justify-between text-[10px] sm:mt-3 sm:text-xs">
              <span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 sm:px-2 sm:text-[11px] dark:bg-emerald-950/60 dark:text-emerald-300">
                {profitMarginPct}% margin
              </span>
              <span className="text-slate-400 sm:text-[11px] dark:text-slate-500">
                {kpis.totalOrdersCount} orders
              </span>
            </div>
          </div>
        )}

        {/* Card 3: Online Orders Queue (Clickable) */}
        <Link
          href="/dashboard/orders?channel=ONLINE"
          className="group rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs active:scale-[0.98] transition-all hover:border-sky-300 hover:shadow-sm sm:rounded-xl sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-800"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="truncate text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">
              Online Pending
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 sm:h-9 sm:w-9 dark:text-sky-400">
              <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between sm:mt-3">
            <p className="text-lg font-bold tracking-tight tabular-nums text-slate-900 sm:text-2xl dark:text-slate-100">
              {kpis.pendingOnlineOrdersCount}
            </p>
            <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-sky-600" />
          </div>
          <p className="mt-2 truncate text-[10px] font-medium text-slate-500 sm:mt-3 sm:text-[11px] dark:text-slate-400">
            Active online queue
          </p>
        </Link>

        {/* Card 4: Customer Due (Clickable) */}
        <Link
          href="/dashboard/customers?hasDueOnly=true"
          className="group rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs active:scale-[0.98] transition-all hover:border-amber-300 hover:shadow-sm sm:rounded-xl sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-amber-800"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="truncate text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">
              Total Due
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 sm:h-9 sm:w-9 dark:text-amber-400">
              <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between sm:mt-3">
            <p className="truncate text-lg font-bold tracking-tight tabular-nums text-slate-900 sm:text-2xl dark:text-slate-100">
              {formatBdt(kpis.totalCustomerDue)}
            </p>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-amber-600" />
          </div>
          <p className="mt-2 truncate text-[10px] font-medium text-slate-500 sm:mt-3 sm:text-[11px] dark:text-slate-400">
            Receivable balance
          </p>
        </Link>
      </div>
      )}

      {/* 3. Middle Row (65% / 35% Split) */}
      <div className="grid gap-6 lg:grid-cols-[65fr_35fr]">
        {/* Left (65%): POS vs Online Sales Trend */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                POS vs Online Sales Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily revenue breakdown across channels
              </p>
            </div>
          </div>

          <SalesTrendChart data={dailySalesTrend} range={range} />
        </section>

        {/* Right (35%): Top Selling Garments & Sizes */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Top Selling Garments &amp; Sizes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ranked by units sold
              </p>
            </div>
          </div>

          {topSellingVariants.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-center dark:border-slate-800 dark:bg-slate-950/40">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No garment sales yet
              </p>
              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                Top performing sizes will rank here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {topSellingVariants.slice(0, 6).map((item, index) => (
                <li
                  key={item.variantId}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.productName}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {item.variantName || item.sku}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          {item.unitsSold} sold
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {formatBdt(item.revenue)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 4. Bottom Row (2-Column Split) */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Orders */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Orders
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest 5 transactions across POS &amp; Online
              </p>
            </div>
            <Link
              href="/dashboard/orders"
              className="text-xs font-semibold text-[var(--color-primary)] hover:underline"
            >
              View all
            </Link>
          </div>

          {latestOrders.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
              No recent orders found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                    <th className="pb-2.5 pr-3">Invoice</th>
                    <th className="pb-2.5 px-3">Channel</th>
                    <th className="pb-2.5 px-3">Status</th>
                    <th className="pb-2.5 pl-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {latestOrders.map((order) => (
                    <tr key={order.id} className="text-xs">
                      <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                        {order.invoiceNumber}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            order.channel === "POS"
                              ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          {order.channel}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${getStatusBadgeClass(
                            order.status
                          )}`}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {formatBdt(order.grandTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Low Stock Size Alerts */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Low Stock Size Alerts
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Variants at or below reorder threshold
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/inventory"
              className="text-xs font-semibold text-[var(--color-primary)] hover:underline"
            >
              Restock
            </Link>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
              All garment sizes are well-stocked.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {lowStockItems.slice(0, 6).map((row) => {
                const productName =
                  row.variant?.product?.name ?? "Unnamed Garment";
                const variantLabel =
                  row.variant?.name ||
                  [row.variant?.color, row.variant?.size]
                    .filter(Boolean)
                    .join(" / ") ||
                  row.variant?.sku ||
                  "—";
                const branchLabel =
                  row.branch?.code || row.branch?.name || "Branch";
                const isOutOfStock = row.stockQty <= 0;

                return (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {productName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {variantLabel}
                        </span>
                        <span className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                          {branchLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          isOutOfStock
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        }`}
                      >
                        {row.stockQty} left
                      </span>
                      <Link
                        href="/dashboard/inventory"
                        className="text-xs font-semibold text-[var(--color-primary)] hover:underline"
                      >
                        Restock
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

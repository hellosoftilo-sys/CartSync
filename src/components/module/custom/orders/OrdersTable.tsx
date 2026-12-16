"use client";

import React, { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowLeftRight, Printer, Store } from "lucide-react";
import { useBranch } from "../../../../context/BranchContext";
import { useCachedData } from "../../../../hooks/useCachedData";
import { CACHE_KEYS, DEFAULT_STALE_TIMES } from "../../../../lib/client-cache";
import { formatBdt } from "../../../../lib/formatters";
import {
  getOrdersAction,
  updateOrderStatusAction,
  type IOrder,
  type OrderChannel,
  type OrderStatus,
} from "../../../../services/commerce/order.service";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";

const ExchangeReturnModal = dynamic(
  () =>
    import("../../../orders/ExchangeReturnModal").then(
      (m) => m.ExchangeReturnModal
    ),
  { ssr: false }
);

const ThermalReceiptModal = dynamic(
  () =>
    import("../pos/ThermalReceiptModal").then((m) => m.ThermalReceiptModal),
  { ssr: false }
);

export interface OrdersTableProps {
  initialOrders: IOrder[];
}

const TRANSITION_STATUSES: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
  "RETURNED",
];

export function OrdersTable({ initialOrders }: OrdersTableProps) {
  const { selectedBranchId, branches } = useBranch();
  const { data: orders, mutate: mutateOrders } = useCachedData<IOrder[]>({
    cacheKey: CACHE_KEYS.orders,
    initialData: initialOrders,
    staleTime: DEFAULT_STALE_TIMES.operational,
    fetcher: async () => {
      const res = await getOrdersAction();
      return res.success && Array.isArray(res.data) ? res.data : null;
    },
  });
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState<"ALL" | OrderChannel>(
    "ALL"
  );
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState<string>("GLOBAL");

  const [receiptOrder, setReceiptOrder] = useState<IOrder | null>(null);
  const [exchangeOrder, setExchangeOrder] = useState<IOrder | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const effectiveBranchId =
    branchFilter === "GLOBAL" ? selectedBranchId : branchFilter;

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (effectiveBranchId !== "ALL" && order.branchId !== effectiveBranchId) {
        return false;
      }
      if (channelFilter !== "ALL" && order.channel !== channelFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && order.status !== statusFilter) {
        return false;
      }
      if (dateFilter) {
        const orderDate = new Date(order.createdAt).toISOString().slice(0, 10);
        if (orderDate !== dateFilter) return false;
      }
      if (!q) return true;
      return (
        order.invoiceNumber.toLowerCase().includes(q) ||
        (order.customerName?.toLowerCase().includes(q) ?? false) ||
        (order.customerPhone?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    orders,
    effectiveBranchId,
    channelFilter,
    statusFilter,
    dateFilter,
    search,
  ]);

  const handleStatusChange = useCallback(
    async (orderId: string, nextStatus: OrderStatus) => {
      setUpdatingOrderId(orderId);
      const previousOrders = orders;
      mutateOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
      try {
        const res = await updateOrderStatusAction(orderId, {
          status: nextStatus,
        });
        if (!res.success) {
          mutateOrders(previousOrders);
        }
      } catch {
        mutateOrders(previousOrders);
      } finally {
        setUpdatingOrderId(null);
      }
    },
    [mutateOrders, orders]
  );

  const columns: IDataTableColumn<IOrder>[] = useMemo(
    () => [
    {
      header: "Invoice",
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
            {row.invoiceNumber}
          </p>
          <p className="text-[11px] text-slate-500">
            {new Date(row.createdAt).toLocaleString()}
          </p>
        </div>
      ),
    },
    {
      header: "Branch & Channel",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Store className="h-3 w-3" />
            {row.branchName || row.branchCode || row.branchId}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              row.channel === "POS"
                ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                : "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
            }`}
          >
            {row?.channel}
          </span>
        </div>
      ),
    },
    {
      header: "Customer",
      cell: (row) => (
        <div className="text-xs">
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {row.customerName || "Walk-in Customer"}
          </p>
          {row.customerPhone && (
            <p className="text-[11px] text-slate-500">{row.customerPhone}</p>
          )}
        </div>
      ),
    },
    {
      header: "Total",
      cell: (row) => (
        <div className="text-xs">
          <p className="font-bold text-slate-900 dark:text-white">
            {formatBdt(row.grandTotal)}
          </p>
          {typeof row.dueAmount === "number" && row.dueAmount > 0 && (
            <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
              Due: {formatBdt(row.dueAmount)}
            </p>
          )}
        </div>
      ),
    },
    {
      header: "Status",
      cell: (row) => (
        <select
          value={row.status}
          disabled={updatingOrderId === row.id}
          onChange={(e) =>
            handleStatusChange(row.id, e.target.value as OrderStatus)
          }
          aria-label={`Order status for ${row.invoiceNumber}`}
          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold focus:outline-none disabled:opacity-50 ${
            row.status === "COMPLETED" || row.status === "DELIVERED"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : row.status === "CANCELLED" ||
                  row.status === "RETURNED" ||
                  row.status === "REFUNDED"
                ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300"
          }`}
        >
          {TRANSITION_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      ),
    },
    {
      header: "Actions",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => {
        const canExchange =
          row.status === "COMPLETED" || row.status === "DELIVERED";
        return (
          <div className="inline-flex items-center justify-end gap-1">
            {canExchange && (
              <button
                type="button"
                onClick={() => setExchangeOrder(row)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-slate-700 dark:text-slate-200"
                title="Exchange / Return"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>Exchange / Return</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setReceiptOrder(row)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              title="Reprint thermal receipt"
            >
              <Printer className="h-4 w-4" />
            </button>
          </div>
        );
      },
    },
  ],
  [handleStatusChange, updatingOrderId]
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Sales & Orders
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Unified POS and Online order history, status transitions, and receipt
          reprints.
        </p>
      </div>

      <DataTable
        data={filteredOrders}
        columns={columns}
        getRowKey={(row) => row.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search invoice number, customer name, or phone..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by branch"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="GLOBAL">Global Branch</option>
              <option value="ALL">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>

            <select
              value={channelFilter}
              onChange={(e) =>
                setChannelFilter(e.target.value as "ALL" | OrderChannel)
              }
              aria-label="Filter by channel"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All Channels</option>
              <option value="POS">POS</option>
              <option value="ONLINE">ONLINE</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | OrderStatus)
              }
              aria-label="Filter by status"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All Statuses</option>
              {TRANSITION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by date"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        }
        emptyTitle="No orders found"
        emptyDescription="No orders match the current filters, or no orders have been placed yet."
        emptyAction={
          (search.trim() !== "" ||
            channelFilter !== "ALL" ||
            statusFilter !== "ALL" ||
            dateFilter !== "" ||
            branchFilter !== "GLOBAL") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setChannelFilter("ALL");
                setStatusFilter("ALL");
                setDateFilter("");
                setBranchFilter("GLOBAL");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            >
              Reset Filters
            </button>
          )
        }
      />

      {receiptOrder && (
        <ThermalReceiptModal
          order={receiptOrder}
          onClose={() => setReceiptOrder(null)}
        />
      )}

      {exchangeOrder && (
        <ExchangeReturnModal
          isOpen={Boolean(exchangeOrder)}
          onClose={() => setExchangeOrder(null)}
          initialOrder={exchangeOrder}
          onExchangeSuccess={({ orderId, updatedOrder }) => {
            if (updatedOrder) {
              mutateOrders((prev) =>
                prev.map((o) => (o.id === orderId ? updatedOrder : o))
              );
            }
            void getOrdersAction().then((res) => {
              if (res.success && Array.isArray(res.data)) {
                mutateOrders(res.data);
              }
            });
          }}
        />
      )}
    </div>
  );
}

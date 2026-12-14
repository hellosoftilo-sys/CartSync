"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import type { IOfflineOrderQueueItem } from "../../../../lib/offline-pos-db";
import type { IOrder } from "../../../../services/commerce/order.service";

export interface OfflineQueueModalProps {
  isOpen: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  queuedOrders: IOfflineOrderQueueItem[];
  onClose: () => void;
  onSyncAll: () => void;
  onRetryOrder: (clientOrderId: string) => void;
  onDiscardOrder: (clientOrderId: string) => void;
  onPrintReceipt: (order: IOrder) => void;
}

function buildFallbackOrderFromQueueItem(item: IOfflineOrderQueueItem): IOrder {
  if (item.receiptOrder) return item.receiptOrder;
  const subtotal = item.payload.items.reduce(
    (sum, i) => sum + (i.unitPrice ?? 0) * i.quantity,
    0
  );
  const discountAmount = item.payload.discountAmount ?? 0;
  const grandTotal = Math.max(0, subtotal - discountAmount);
  return {
    id: item.clientOrderId,
    invoiceNumber: item.offlineReceiptNo,
    branchId: item.payload.branchId,
    channel: "POS",
    status: "COMPLETED",
    customerId: item.payload.customerId ?? null,
    customerName: item.payload.customerName ?? null,
    customerPhone: item.payload.customerPhone ?? null,
    items: item.payload.items.map((i, idx) => ({
      id: `${item.clientOrderId}_${idx}`,
      variantId: i.variantId,
      productName: i.variantId,
      sku: i.variantId,
      quantity: i.quantity,
      unitPrice: i.unitPrice ?? 0,
      discount: i.discount ?? 0,
      totalPrice: (i.unitPrice ?? 0) * i.quantity,
    })),
    subtotal,
    discountAmount,
    grandTotal,
    paidAmount: item.payload.paidAmount ?? grandTotal,
    paymentMethod: item.payload.paymentMethod,
    payments: (item.payload.paymentDetails ?? []).map((p) => ({
      method: p.method,
      amount: p.amount,
    })),
    createdAt: item.localCreatedAt,
  };
}

export function OfflineQueueModal({
  isOpen,
  isOnline,
  isSyncing,
  queuedOrders,
  onClose,
  onSyncAll,
  onRetryOrder,
  onDiscardOrder,
  onPrintReceipt,
}: OfflineQueueModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
              <CloudOff className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Offline Bills Queue ({queuedOrders.length})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isOnline
                  ? "Connected — queued bills auto-sync in chronological order."
                  : "Offline Mode — bills are saved locally in IndexedDB."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {queuedOrders.length > 0 && (
              <button
                type="button"
                disabled={!isOnline || isSyncing}
                onClick={onSyncAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`}
                />
                <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close offline queue"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {queuedOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-500" />
              <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                All Offline Bills Synced
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                There are no pending or failed offline orders in the queue.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {queuedOrders.map((item) => {
                const receipt = buildFallbackOrderFromQueueItem(item);
                const itemCount = item.payload.items.reduce(
                  (sum, i) => sum + i.quantity,
                  0
                );

                return (
                  <div
                    key={item.clientOrderId}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.offlineReceiptNo}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              item.status === "FAILED"
                                ? "bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300"
                                : item.status === "SYNCING"
                                  ? "bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                                  : "bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300"
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {new Date(item.localCreatedAt).toLocaleString()} •{" "}
                          {itemCount} item{itemCount === 1 ? "" : "s"} •{" "}
                          {item.payload.paymentMethod}
                          {item.payload.customerName
                            ? ` • ${item.payload.customerName}`
                            : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatBdt(receipt.grandTotal)}
                        </p>
                      </div>
                    </div>

                    {item.status === "FAILED" && item.errorMessage && (
                      <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{item.errorMessage}</span>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onPrintReceipt(receipt)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Printer className="h-3 w-3" />
                        Print
                      </button>

                      <button
                        type="button"
                        disabled={!isOnline || item.status === "SYNCING"}
                        onClick={() => onRetryOrder(item.clientOrderId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-300"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>

                      <button
                        type="button"
                        disabled={item.status === "SYNCING"}
                        onClick={() => onDiscardOrder(item.clientOrderId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        Discard
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

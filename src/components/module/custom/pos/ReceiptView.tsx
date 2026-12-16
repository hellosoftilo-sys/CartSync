"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  MessageCircle,
  Printer,
} from "lucide-react";
import {
  cacheReceiptOrder,
  getCachedReceiptOrder,
} from "../../../../lib/offline-pos-db";
import {
  getOrderByIdAction,
  getOrderByInvoiceAction,
  type IOrder,
} from "../../../../services/commerce/order.service";
import { PrintPortal } from "../../../shared/PrintPortal";
import {
  getThermalReceiptWhatsAppUrl,
  ThermalReceiptPaper,
} from "./ThermalReceiptModal";

export interface ReceiptViewProps {
  orderId: string;
}

export function ReceiptView({ orderId }: ReceiptViewProps) {
  const [paperWidth, setPaperWidth] = useState<"80mm" | "58mm">("80mm");
  const [order, setOrder] = useState<IOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isHydrating, setIsHydrating] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const resolveReceipt = async () => {
      setIsLoading(true);
      const decodedId = decodeURIComponent(orderId || "").trim();

      // 1. Offline-first instant lookup: sessionStorage -> IndexedDB recent_receipts -> offline_orders_queue
      const cached = await getCachedReceiptOrder(decodedId);
      if (cancelled) return;

      if (cached) {
        setOrder(cached);
        setIsLoading(false);
      }

      // 2. Hydrate / verify from backend when online
      const isOfflineOnly =
        decodedId.startsWith("off_") || decodedId.startsWith("OFF-");
      const isOnline =
        typeof navigator === "undefined" ? true : navigator.onLine;

      if (!isOnline || isOfflineOnly) {
        if (!cancelled) setIsLoading(false);
        return;
      }

      if (cached) {
        setIsHydrating(true);
      }

      try {
        let remoteOrder: IOrder | null = null;
        const byId = await getOrderByIdAction(decodedId);
        if (byId.success && byId.data) {
          remoteOrder = byId.data;
        } else {
          const byInv = await getOrderByInvoiceAction(decodedId);
          if (byInv.success && byInv.data) {
            remoteOrder = byInv.data;
          }
        }

        if (!cancelled && remoteOrder) {
          setOrder(remoteOrder);
          void cacheReceiptOrder(remoteOrder);
        }
      } catch {
        // Offline or unreachable; keep cached order if present
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setIsHydrating(false);
        }
      }
    };

    void resolveReceipt();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (isLoading && !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-100 p-6 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        <p className="text-xs font-medium">Loading thermal receipt...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
            Receipt Not Found
          </h1>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            We couldn&apos;t locate receipt{" "}
            <span className="font-mono font-semibold">{orderId}</span> locally
            or on the server.
          </p>
          <Link
            href="/pos"
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to POS
          </Link>
        </div>
      </div>
    );
  }

  const resolvedInvoice =
    order.invoiceNumber || order.invoiceNo || order.id || orderId;

  const receiptContent = (
    <ThermalReceiptPaper
      order={order}
      paperWidth={paperWidth}
      isLoadingItems={isHydrating}
    />
  );

  const handleWhatsAppShare = () => {
    const url = getThermalReceiptWhatsAppUrl(order, resolvedInvoice);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <div className="min-h-screen bg-slate-100 px-4 py-6 dark:bg-slate-950 print:hidden">
        <div className="mx-auto max-w-md space-y-4">
          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <Link
              href="/pos"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[var(--color-primary)] dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to POS
            </Link>

            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[11px] dark:border-slate-700">
              <button
                type="button"
                onClick={() => setPaperWidth("80mm")}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  paperWidth === "80mm"
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                80mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth("58mm")}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  paperWidth === "58mm"
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                58mm
              </button>
            </div>
          </div>

          {/* Receipt Preview */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            {receiptContent}
          </div>

          {/* Print & Share Actions */}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              <MessageCircle className="h-4 w-4" />
              Share on WhatsApp
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:opacity-90"
            >
              <Printer className="h-4 w-4" />
              Print Receipt
            </button>
          </div>
        </div>
      </div>

      <PrintPortal>
        <style>{`
          @media print {
            @page {
              size: ${paperWidth} auto;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
            }
          }
        `}</style>
        {receiptContent}
      </PrintPortal>
    </>
  );
}

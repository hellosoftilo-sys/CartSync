"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search, Truck } from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import {
  getOrderByInvoiceAction,
  type IOrder,
} from "../../../../services/commerce/order.service";

export interface TrackOrderViewProps {
  initialInvoice?: string;
  initialOrder?: IOrder | null;
}

export function TrackOrderView({
  initialInvoice = "",
  initialOrder = null,
}: TrackOrderViewProps) {
  const [invoiceNo, setInvoiceNo] = useState(initialInvoice);
  const [order, setOrder] = useState<IOrder | null>(initialOrder);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceNo.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await getOrderByInvoiceAction(invoiceNo.trim());
      if (!res.success || !res.data) {
        setOrder(null);
        setError(res.message || "Order not found for that invoice number.");
        return;
      }
      setOrder(res.data);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Shop
          </Link>
          <span className="flex items-center gap-2 text-sm font-bold">
            <Truck className="h-4 w-4 text-[var(--color-primary)]" />
            {siteConfig.appName} Order Tracker
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold">Track Your Order</h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter your invoice number to view live fulfillment and delivery
            status.
          </p>

          <form onSubmit={handleSearch} className="mt-5 flex gap-2">
            <input
              type="text"
              required
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="e.g. INV-20261212-0001"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              {isLoading ? "Searching..." : "Track"}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {order && (
            <div className="mt-6 space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Invoice</p>
                  <p className="font-mono text-base font-bold">
                    {order.invoiceNumber}
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  {order.status}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 text-xs dark:bg-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer</span>
                  <span className="font-medium">
                    {order.customerName || "Guest"}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between">
                  <span className="text-slate-500">Grand Total</span>
                  <span className="font-bold">
                    {formatBdt(order.grandTotal)}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between">
                  <span className="text-slate-500">Placed On</span>
                  <span>{new Date(order.createdAt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Search, Truck } from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import {
  getOrderByInvoiceAction,
  type IOrder,
} from "../../../../services/commerce/order.service";
import { findRecentStorefrontOrder } from "./cart-store";
import { StorefrontShell } from "./StorefrontShell";

export interface TrackOrderViewProps {
  initialInvoice?: string;
  initialOrder?: IOrder | null;
}

const subscribeNoop = () => () => {};
const getServerTrue = () => false;
const getClientTrue = () => true;

export function TrackOrderView({
  initialInvoice = "",
  initialOrder = null,
}: TrackOrderViewProps) {
  const sanitizedInitial =
    initialInvoice && initialInvoice !== "undefined" ? initialInvoice : "";
  const [invoiceNo, setInvoiceNo] = useState(sanitizedInitial);
  const [searchedOrder, setSearchedOrder] = useState<IOrder | null>(
    initialOrder
  );
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const isClient = useSyncExternalStore(
    subscribeNoop,
    getClientTrue,
    getServerTrue
  );

  const order =
    searchedOrder ??
    (isClient && sanitizedInitial
      ? findRecentStorefrontOrder(sanitizedInitial)
      : null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceNo.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await getOrderByInvoiceAction(invoiceNo.trim());
      if (res.success && res.data) {
        setSearchedOrder(res.data);
        return;
      }
      const localMatch = findRecentStorefrontOrder(invoiceNo.trim());
      if (localMatch) {
        setSearchedOrder(localMatch);
        return;
      }
      setSearchedOrder(null);
      setError(res.message || "Order not found for that invoice number.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <StorefrontShell>
      <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141416] p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <Truck className="h-5 w-5 text-[#C8A97E]" />
            <h1 className="font-serif text-2xl font-normal text-[#F5F3EF]">
              Track Your Order
            </h1>
          </div>
          <p className="mt-1.5 text-xs text-[#9A958E]">
            Enter your invoice number to view live fulfillment and delivery
            status.
          </p>

          <form onSubmit={handleSearch} className="mt-5 flex gap-2">
            <input
              type="text"
              required
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="e.g. INV-20261217-0001"
              className="flex-1 rounded-full border border-white/10 bg-[#0B0B0C] px-4 py-2.5 font-mono text-xs text-[#F5F3EF] placeholder:text-[#9A958E]/60 focus:border-[#C8A97E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C8A97E] px-5 py-2.5 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] disabled:opacity-40"
            >
              <Search className="h-4 w-4" />
              {isLoading ? "Searching..." : "Track"}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          {order && (
            <div className="mt-6 space-y-4 border-t border-white/10 pt-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#9A958E]">
                    Invoice
                  </p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-[#F5F3EF]">
                    {order.invoiceNumber || order.invoiceNo || order.id}
                  </p>
                </div>
                <span className="rounded-full border border-[#C8A97E]/40 bg-[#C8A97E]/15 px-3 py-1 text-xs font-semibold text-[#C8A97E]">
                  {order.status}
                </span>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B0B0C] p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#9A958E]">Customer</span>
                  <span className="font-medium text-[#F5F3EF]">
                    {order.customerName || "Guest"}
                  </span>
                </div>
                <div className="mt-2 flex justify-between">
                  <span className="text-[#9A958E]">Grand Total</span>
                  <span className="font-semibold tabular-nums text-[#C8A97E]">
                    {formatBdt(order.grandTotal)}
                  </span>
                </div>
                <div className="mt-2 flex justify-between">
                  <span className="text-[#9A958E]">Placed On</span>
                  <span className="text-[#F5F3EF]">
                    {new Date(order.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </StorefrontShell>
  );
}

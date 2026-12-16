"use client";

import React, { useEffect, useMemo, useState } from "react";
import { MessageCircle, Printer, X } from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import {
  getOrderByIdAction,
  getOrderByInvoiceAction,
  type IOrder,
} from "../../../../services/commerce/order.service";
import { PrintPortal } from "../../../shared/PrintPortal";

export interface ThermalReceiptModalProps {
  order: IOrder | null;
  onClose: () => void;
}

function buildInvoiceBars(value: string): number[] {
  const seed = value || "INV-0001";
  const bars: number[] = [2, 1, 2];
  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    bars.push((code % 3) + 1);
    bars.push(((code >> 2) % 2) + 1);
    bars.push(((code >> 4) % 3) + 1);
    bars.push(1);
  }
  bars.push(2, 1, 2);
  return bars;
}

export interface ThermalReceiptPaperProps {
  order: IOrder;
  paperWidth: "80mm" | "58mm";
  isLoadingItems?: boolean;
}

export function getThermalReceiptWhatsAppUrl(
  order: IOrder,
  resolvedInvoice: string
): string {
  const items = Array.isArray(order.items) ? order.items : [];
  const lines = [
    `*${siteConfig.appName}*`,
    order.branchName
      ? `${order.branchName}${order.branchCode ? ` (${order.branchCode})` : ""}`
      : "",
    `Invoice: ${resolvedInvoice}`,
    `Date: ${new Date(order.createdAt || Date.now()).toLocaleString()}`,
    order.customerName ? `Customer: ${order.customerName}` : "",
    "---",
    ...items.map((it) => {
      const variant = [it.size, it.color].filter(Boolean).join(" / ");
      return `${it.productName}${variant ? ` (${variant})` : ""} x${it.quantity} = ${formatBdt(it.totalPrice ?? it.unitPrice * it.quantity)}`;
    }),
    "---",
    `Total: *${formatBdt(order.grandTotal)}*`,
    `Thank you for shopping with ${siteConfig.appName}!`,
  ]
    .filter(Boolean)
    .join("\n");

  const rawPhone = (order.customerPhone || "").replace(/[^0-9]/g, "");
  const phone =
    rawPhone.length === 11 && rawPhone.startsWith("01")
      ? `88${rawPhone}`
      : rawPhone;
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(lines)}`
    : `https://wa.me/?text=${encodeURIComponent(lines)}`;
}

export function ThermalReceiptPaper({
  order: activeOrder,
  paperWidth,
  isLoadingItems = false,
}: ThermalReceiptPaperProps) {
  const resolvedInvoice =
    activeOrder.invoiceNumber ||
    activeOrder.invoiceNo ||
    activeOrder.id ||
    "";

  const bars = useMemo(
    () => buildInvoiceBars(resolvedInvoice),
    [resolvedInvoice]
  );

  const items = Array.isArray(activeOrder.items) ? activeOrder.items : [];
  const payments = Array.isArray(activeOrder.payments)
    ? activeOrder.payments
    : [];
  const totalBarWidth = bars.reduce((sum, w) => sum + w * 2, 0);

  return (
    <div
      className={`mx-auto bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm print:mx-auto print:p-2 print:shadow-none ${
        paperWidth === "58mm"
          ? "w-[220px] text-[10px] print:w-[58mm]"
          : "w-[300px] print:w-[80mm]"
      }`}
    >
      {/* Store Header */}
      <div className="border-b border-dashed border-slate-400 pb-2.5 text-center">
        <p className="text-sm font-bold uppercase tracking-wide">
          {siteConfig.appName}
        </p>
        <p className="font-semibold">
          {activeOrder.branchName || "Main Branch"}
          {activeOrder.branchCode ? ` (${activeOrder.branchCode})` : ""}
        </p>
        {activeOrder.branchAddress && (
          <p className="text-[10px] text-slate-600">
            {activeOrder.branchAddress}
          </p>
        )}
        {activeOrder.branchPhone && (
          <p className="text-[10px] text-slate-600">
            Tel: {activeOrder.branchPhone}
          </p>
        )}
        {activeOrder.channel === "ONLINE" && (
          <p className="mt-1 text-[10px] font-bold uppercase tracking-wider">
            ONLINE ORDER PACKING SLIP
          </p>
        )}
        {activeOrder.invoiceNumber?.startsWith("OFF-") && (
          <p className="mt-1 inline-block rounded border border-slate-900 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
            OFFLINE RECEIPT
          </p>
        )}
      </div>

      {/* Invoice Meta */}
      <div className="space-y-0.5 border-b border-dashed border-slate-400 py-2 text-[10px]">
        <div className="flex justify-between">
          <span>Invoice:</span>
          <span className="font-bold">{resolvedInvoice}</span>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{new Date(activeOrder.createdAt).toLocaleString()}</span>
        </div>
        {activeOrder.cashierName && (
          <div className="flex justify-between">
            <span>Cashier:</span>
            <span>{activeOrder.cashierName}</span>
          </div>
        )}
        {activeOrder.customerName && (
          <div className="flex justify-between">
            <span>Customer:</span>
            <span>
              {activeOrder.customerName}
              {activeOrder.customerPhone
                ? ` (${activeOrder.customerPhone})`
                : ""}
            </span>
          </div>
        )}
      </div>

      {/* Shipping Info for Online Orders */}
      {activeOrder.shippingInfo && (
        <div className="space-y-0.5 border-b border-dashed border-slate-400 py-2 text-[10px]">
          <p className="font-bold uppercase">Deliver To:</p>
          <p>
            {activeOrder.shippingInfo.recipientName} (
            {activeOrder.shippingInfo.phone})
          </p>
          <p>
            {activeOrder.shippingInfo.address}
            {activeOrder.shippingInfo.city
              ? `, ${activeOrder.shippingInfo.city}`
              : ""}
          </p>
          {activeOrder.shippingInfo.courierNote && (
            <p className="italic">
              Note: {activeOrder.shippingInfo.courierNote}
            </p>
          )}
        </div>
      )}

      {/* Items Table */}
      <table className="w-full border-b border-dashed border-slate-400 py-2 text-[10px]">
        <thead>
          <tr className="border-b border-dashed border-slate-300 text-left">
            <th className="py-1 font-bold">Item</th>
            <th className="py-1 text-right font-bold">Qty</th>
            <th className="py-1 text-right font-bold">Total</th>
          </tr>
        </thead>
        <tbody>
          {isLoadingItems && items.length === 0 ? (
            <tr>
              <td colSpan={3} className="py-2 text-center text-slate-400">
                Loading items...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={3} className="py-2 text-center text-slate-400">
                No line items available
              </td>
            </tr>
          ) : (
            items.map((item, idx) => (
              <tr key={item.id ?? idx} className="align-top">
                <td className="py-1 pr-1">
                  <div className="font-semibold">
                    {item.productName || "Item"}
                  </div>
                  <div className="text-[9px] text-slate-600">
                    {[item.sku, item.size, item.color].filter(Boolean).join(" • ")}
                    {item.sku || item.size || item.color ? " @ " : "@ "}
                    {formatBdt(item.unitPrice)}
                  </div>
                </td>
                <td className="py-1 text-right">{item.quantity}</td>
                <td className="py-1 text-right font-semibold">
                  {formatBdt(item.totalPrice ?? item.unitPrice * item.quantity)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Totals */}
      <div className="space-y-1 border-b border-dashed border-slate-400 py-2 text-[10px]">
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span>
            {formatBdt(activeOrder.subtotal ?? activeOrder.grandTotal ?? 0)}
          </span>
        </div>
        {(activeOrder.discountAmount ?? 0) > 0 && (
          <div className="flex justify-between">
            <span>Discount:</span>
            <span>-{formatBdt(activeOrder.discountAmount)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-slate-300 pt-1 text-xs font-bold">
          <span>GRAND TOTAL:</span>
          <span>{formatBdt(activeOrder.grandTotal ?? 0)}</span>
        </div>
        <div className="flex justify-between">
          <span>Paid:</span>
          <span>{formatBdt(activeOrder.paidAmount ?? 0)}</span>
        </div>
        {payments.length > 0 && (
          <div className="text-[9px] text-slate-600">
            {payments
              .map((p) => `${p.method}: ${formatBdt(p.amount)}`)
              .join(" | ")}
          </div>
        )}
        {typeof activeOrder.changeAmount === "number" &&
          activeOrder.changeAmount > 0 && (
            <div className="flex justify-between font-semibold">
              <span>Change Return:</span>
              <span>{formatBdt(activeOrder.changeAmount)}</span>
            </div>
          )}
        {typeof activeOrder.dueAmount === "number" &&
          activeOrder.dueAmount > 0 && (
            <div className="flex justify-between font-bold text-red-700">
              <span>Due Balance:</span>
              <span>{formatBdt(activeOrder.dueAmount)}</span>
            </div>
          )}
      </div>

      {/* Barcode & Footer */}
      <div className="pt-2.5 text-center">
        <div className="flex justify-center">
          <svg
            viewBox={`0 0 ${totalBarWidth} 36`}
            className="h-9 w-full max-w-[180px]"
            role="img"
            aria-label={`Invoice barcode ${activeOrder.invoiceNumber}`}
          >
            {bars.reduce<{ x: number; nodes: React.ReactNode[] }>(
              (acc, width, idx) => {
                const pxWidth = width * 2;
                if (idx % 2 === 0) {
                  acc.nodes.push(
                    <rect
                      key={idx}
                      x={acc.x}
                      y={0}
                      width={pxWidth}
                      height={36}
                      fill="#0f172a"
                    />
                  );
                }
                acc.x += pxWidth;
                return acc;
              },
              { x: 0, nodes: [] }
            ).nodes}
          </svg>
        </div>
        <p className="mt-1 text-[10px] font-semibold">
          {activeOrder.invoiceNumber}
        </p>
        <p className="mt-2 text-[9px] text-slate-600">
          Thank you for shopping with {siteConfig.appName}!
        </p>
        <p className="text-[9px] text-slate-500">{siteConfig.tagline}</p>
      </div>
    </div>
  );
}

export function ThermalReceiptModal({
  order,
  onClose,
}: ThermalReceiptModalProps) {
  const [paperWidth, setPaperWidth] = useState<"80mm" | "58mm">("80mm");
  const [hydratedOrder, setHydratedOrder] = useState<IOrder | null>(null);
  const [isLoadingItems, setIsLoadingItems] = useState(false);

  const activeOrder =
    hydratedOrder && hydratedOrder.id === order?.id ? hydratedOrder : order;

  useEffect(() => {
    if (!order) return;
    if (Array.isArray(order.items) && order.items.length > 0) return;
    let cancelled = false;
    const loadFullOrder = async () => {
      setIsLoadingItems(true);
      try {
        if (order.id && !order.id.startsWith("off_")) {
          const byId = await getOrderByIdAction(order.id);
          if (!cancelled && byId.success && byId.data) {
            setHydratedOrder(byId.data);
            return;
          }
        }
        const invoice = order.invoiceNumber || order.invoiceNo || "";
        if (invoice) {
          const res = await getOrderByInvoiceAction(invoice);
          if (!cancelled && res.success && res.data) {
            setHydratedOrder(res.data);
          }
        }
      } finally {
        if (!cancelled) setIsLoadingItems(false);
      }
    };
    void loadFullOrder();
    return () => {
      cancelled = true;
    };
  }, [order]);

  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [order, onClose]);

  if (!activeOrder) return null;

  const resolvedInvoice =
    activeOrder.invoiceNumber ||
    activeOrder.invoiceNo ||
    activeOrder.id ||
    "";

  const receiptContent = (
    <ThermalReceiptPaper
      order={activeOrder}
      paperWidth={paperWidth}
      isLoadingItems={isLoadingItems}
    />
  );

  const handleWhatsAppShare = () => {
    const url = getThermalReceiptWhatsAppUrl(activeOrder, resolvedInvoice);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="flex max-h-[90vh] w-full max-w-md flex-col rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeOrder.channel === "ONLINE"
                  ? "Packing Slip / Invoice"
                  : "Thermal Receipt"}
              </h3>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[11px] dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setPaperWidth("80mm")}
                  className={`rounded-md px-2 py-0.5 font-semibold ${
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
                  className={`rounded-md px-2 py-0.5 font-semibold ${
                    paperWidth === "58mm"
                      ? "bg-[var(--color-primary)] text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  58mm
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Preview */}
          <div className="overflow-y-auto bg-slate-100 p-4 dark:bg-slate-950">
            {receiptContent}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-3 dark:border-slate-800">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Share on WhatsApp
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-90"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              New Sale (Esc / Enter)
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

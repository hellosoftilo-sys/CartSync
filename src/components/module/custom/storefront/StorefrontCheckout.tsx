"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import {
  onlineCheckoutAction,
  type IOrder,
} from "../../../../services/commerce/order.service";
import {
  STOREFRONT_CART_KEY,
  saveStorefrontCart,
  type StorefrontCartItem,
} from "./StorefrontCatalog";

const EMPTY_CART: StorefrontCartItem[] = [];
let cachedRaw: string | null = null;
let cachedParsed: StorefrontCartItem[] = EMPTY_CART;

function getSnapshot(): StorefrontCartItem[] {
  try {
    const raw = localStorage.getItem(STOREFRONT_CART_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    cachedParsed = raw ? (JSON.parse(raw) as StorefrontCartItem[]) : EMPTY_CART;
    return cachedParsed;
  } catch {
    return EMPTY_CART;
  }
}

function getServerSnapshot(): StorefrontCartItem[] {
  return EMPTY_CART;
}

function subscribe(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener("cartsync-storefront-cart", handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener("cartsync-storefront-cart", handler);
  };
}

export function StorefrontCheckout() {
  const cart = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [courierNote, setCourierNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "BKASH" | "NAGAD" | "CARD"
  >("CASH");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<IOrder | null>(null);

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const updateQty = (variantId: string, delta: number) => {
    const next = cart
      .map((item) =>
        item.variantId === variantId
          ? { ...item, quantity: item.quantity + delta }
          : item
      )
      .filter((item) => item.quantity > 0);
    saveStorefrontCart(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setError("Your shopping bag is empty.");
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !address.trim()) {
      setError("Name, phone number, and delivery address are required.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await onlineCheckoutAction({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        items: cart.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        paymentMethod,
        shippingInfo: {
          recipientName: customerName.trim(),
          phone: customerPhone.trim(),
          address: address.trim(),
          city: city.trim() || undefined,
          courierNote: courierNote.trim() || undefined,
        },
        note: note.trim() || undefined,
      });

      if (!res.success || !res.data) {
        setError(res.message || "Checkout failed. Please try again.");
        return;
      }

      saveStorefrontCart([]);
      setPlacedOrder(res.data);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (placedOrder) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border border-emerald-200 bg-white p-8 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
            Order Confirmed!
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Your order has been placed and stock has been reserved.
          </p>
          <div className="mt-5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
            <p className="text-xs text-slate-500">Invoice Number</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
              {placedOrder.invoiceNumber}
            </p>
          </div>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              href={`/track-order?invoice=${encodeURIComponent(placedOrder.invoiceNumber)}`}
              className="rounded-lg bg-[var(--color-primary)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90"
            >
              Track Order
            </Link>
            <Link
              href="/shop"
              className="rounded-lg border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Shop
          </Link>
          <span className="flex items-center gap-2 text-sm font-bold">
            <ShoppingBag className="h-4 w-4 text-[var(--color-primary)]" />
            {siteConfig.appName} Checkout
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
        >
          <h1 className="text-lg font-bold">Express Checkout</h1>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">
                Email (Optional)
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">
                Delivery Address *
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as "CASH" | "BKASH" | "NAGAD" | "CARD"
                  )
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="CASH">Cash on Delivery</option>
                <option value="BKASH">bKash</option>
                <option value="NAGAD">Nagad</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">
                Courier / Order Note
              </label>
              <input
                type="text"
                value={courierNote || note}
                onChange={(e) => {
                  setCourierNote(e.target.value);
                  setNote(e.target.value);
                }}
                placeholder="Call before delivery, etc."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || cart.length === 0}
            className="w-full rounded-lg bg-[var(--color-primary)] py-3 text-sm font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
          >
            {isSubmitting
              ? "Placing Order..."
              : `Place Order (${formatBdt(subtotal)})`}
          </button>
        </form>

        <aside className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold">Order Summary ({cart.length})</h2>
          {cart.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">Your bag is empty.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {cart.map((item) => (
                <li
                  key={item.variantId}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.productName}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {item.sku} • {formatBdt(item.unitPrice)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateQty(item.variantId, -1)}
                      className="rounded border p-1 dark:border-slate-700"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center font-bold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.variantId, 1)}
                      className="rounded border p-1 dark:border-slate-700"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQty(item.variantId, -item.quantity)}
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex justify-between text-base font-bold">
              <span>Total</span>
              <span>{formatBdt(subtotal)}</span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

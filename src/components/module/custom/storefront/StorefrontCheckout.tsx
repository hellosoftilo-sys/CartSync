"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  MapPin,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import {
  validateCouponAction,
  type ICouponValidationResult,
} from "../../../../services/commerce/marketing.service";
import {
  onlineCheckoutAction,
  type IOrder,
} from "../../../../services/commerce/order.service";
import {
  saveRecentStorefrontOrder,
  saveStorefrontCart,
  updateStorefrontCartQty,
  useStorefrontCart,
} from "./cart-store";
import { StorefrontShell } from "./StorefrontShell";

type DeliveryArea = "INSIDE_DHAKA" | "OUTSIDE_DHAKA";
type CheckoutPaymentMethod = "CASH" | "BKASH";

const DELIVERY_FEES: Record<DeliveryArea, { label: string; fee: number; eta: string; city: string }> = {
  INSIDE_DHAKA: {
    label: "Inside Dhaka",
    fee: 70,
    eta: "1–2 Business Days",
    city: "Dhaka",
  },
  OUTSIDE_DHAKA: {
    label: "Outside Dhaka",
    fee: 130,
    eta: "2–4 Business Days",
    city: "Outside Dhaka",
  },
};

const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

export function StorefrontCheckout() {
  const cart = useStorefrontCart();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryArea, setDeliveryArea] = useState<DeliveryArea>("INSIDE_DHAKA");
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<CheckoutPaymentMethod>("CASH");
  const [courierNote, setCourierNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<IOrder | null>(null);
  const [confirmedItems, setConfirmedItems] = useState<
    Array<{
      productName: string;
      variantLabel: string;
      quantity: number;
      unitPrice: number;
    }>
  >([]);
  const [confirmedDeliveryFee, setConfirmedDeliveryFee] = useState(70);

  // Promo code state
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] =
    useState<ICouponValidationResult | null>(null);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const deliveryInfo = DELIVERY_FEES[deliveryArea];
  const deliveryCharge = cart.length > 0 ? deliveryInfo.fee : 0;
  const discountAmount = appliedCoupon
    ? Math.min(subtotal, appliedCoupon.discountAmount)
    : 0;
  const grandTotal = Math.max(0, subtotal - discountAmount + deliveryCharge);

  const handleApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    if (cart.length === 0) {
      setPromoError("Add items to your bag before applying a promo code.");
      return;
    }
    setIsValidatingPromo(true);
    setPromoError(null);
    try {
      const res = await validateCouponAction({
        code,
        subtotal,
        channel: "ONLINE",
        customerPhone: customerPhone.replace(/[\s-]/g, "").trim() || undefined,
      });
      if (!res.success || !res.data || !res.data.valid) {
        setAppliedCoupon(null);
        setPromoError(
          res.data?.message || res.message || "Invalid or expired promo code."
        );
        return;
      }
      setAppliedCoupon(res.data);
      setPromoInput(res.data.code || code);
    } finally {
      setIsValidatingPromo(false);
    }
  };

  const handleRemovePromo = () => {
    setAppliedCoupon(null);
    setPromoInput("");
    setPromoError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setError("Your shopping bag is empty.");
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.replace(/[\s-]/g, "").trim();
    const cleanAddress = address.trim();

    if (!cleanName || !cleanPhone || !cleanAddress) {
      setError("Full Name, Mobile Number, and Delivery Address are required.");
      return;
    }

    if (!BD_PHONE_REGEX.test(cleanPhone)) {
      setError(
        "Please enter a valid 11-digit Bangladeshi mobile number (e.g. 01712345678)."
      );
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const snapshotItems = cart.map((item) => ({
        productName: item.productName,
        variantLabel: item.variantLabel,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      }));

      const res = await onlineCheckoutAction({
        customerName: cleanName,
        customerPhone: cleanPhone,
        items: cart.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        deliveryCharge: deliveryInfo.fee,
        discountAmount: discountAmount > 0 ? discountAmount : undefined,
        couponCode: appliedCoupon ? appliedCoupon.code : undefined,
        paymentMethod,
        shippingInfo: {
          recipientName: cleanName,
          phone: cleanPhone,
          address: cleanAddress,
          city: deliveryInfo.city,
          courierNote: courierNote.trim() || undefined,
        },
        note: courierNote.trim() || undefined,
      });

      if (!res.success || !res.data) {
        setError(res.message || "Checkout failed. Please try again.");
        return;
      }

      saveRecentStorefrontOrder(res.data);
      saveStorefrontCart([]);
      setConfirmedItems(snapshotItems);
      setConfirmedDeliveryFee(deliveryInfo.fee);
      setPlacedOrder(res.data);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (placedOrder) {
    const orderItems =
      placedOrder.items && placedOrder.items.length > 0
        ? placedOrder.items.map((it) => ({
            productName: it.productName,
            variantLabel: [it.size, it.color].filter(Boolean).join(" / "),
            quantity: it.quantity,
            unitPrice: Number(it.unitPrice),
          }))
        : confirmedItems;

    return (
      <StorefrontShell>
        <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8 dark:border-emerald-900/60 dark:bg-slate-900">
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
                Order Confirmed!
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Thank you, {placedOrder.customerName || customerName}. Your
                order has been received and inventory has been reserved.
              </p>
            </div>

            <div className="mt-6 grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2 dark:bg-slate-800">
              <div>
                <p className="text-slate-500">Order / Invoice ID</p>
                <p className="mt-0.5 font-mono text-base font-bold text-slate-900 dark:text-white">
                  {placedOrder.invoiceNumber}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-slate-500">Payment Method</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {placedOrder.paymentMethod === "BKASH"
                    ? "bKash / Online"
                    : "Cash on Delivery"}
                </p>
              </div>
            </div>

            {orderItems.length > 0 && (
              <div className="mt-6">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Items Summary
                </h2>
                <ul className="mt-2 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {orderItems.map((item, idx) => (
                    <li
                      key={`${item.productName}-${idx}`}
                      className="flex items-center justify-between py-2.5"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {item.productName}{" "}
                          <span className="text-slate-500">
                            &times; {item.quantity}
                          </span>
                        </p>
                        {item.variantLabel && (
                          <p className="text-[11px] text-slate-500">
                            {item.variantLabel}
                          </p>
                        )}
                      </div>
                      <span className="font-bold">
                        {formatBdt(item.unitPrice * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                  <div className="flex justify-between text-slate-500">
                    <span>Delivery Charge</span>
                    <span>
                      {formatBdt(
                        placedOrder.deliveryCharge ?? confirmedDeliveryFee
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                    <span>Grand Total</span>
                    <span>{formatBdt(placedOrder.grandTotal)}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Link
                href={`/track-order?invoice=${encodeURIComponent(placedOrder.invoiceNumber)}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 py-2.5 text-xs font-bold text-white hover:opacity-90"
              >
                <Truck className="h-4 w-4" />
                Track Order
              </Link>
              <Link
                href="/shop"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Continue Shopping
              </Link>
            </div>
          </div>
        </div>
      </StorefrontShell>
    );
  }

  return (
    <StorefrontShell>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-[var(--color-primary)] dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Continue Shopping
          </Link>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <ShoppingBag className="h-4 w-4 text-[var(--color-primary)]" />
            One-Page Checkout
          </span>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Checkout Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h1 className="text-xl font-bold">Delivery &amp; Payment</h1>
              <p className="mt-1 text-xs text-slate-500">
                Complete your order in under 30 seconds — no account required.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="checkout-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Full Name *
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Tanvir Ahmed"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Mobile Number (01XXXXXXXXX) *
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="01712345678"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Delivery Area Radio Cards */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Delivery Area *
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                {(Object.keys(DELIVERY_FEES) as DeliveryArea[]).map((key) => {
                  const opt = DELIVERY_FEES[key];
                  const selected = deliveryArea === key;
                  return (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-all ${
                        selected
                          ? "border-[var(--color-primary)] bg-blue-50/70 ring-1 ring-[var(--color-primary)] dark:bg-blue-950/30"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="deliveryArea"
                        value={key}
                        checked={selected}
                        onChange={() => setDeliveryArea(key)}
                        className="mt-1 accent-[var(--color-primary)]"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                            {opt.label}
                          </span>
                          <span>{formatBdt(opt.fee)}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Est. delivery: {opt.eta}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="checkout-address"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Full Delivery Address *
              </label>
              <textarea
                id="checkout-address"
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, Road, Block/Sector, Area / District"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {/* Payment Method Radio Cards */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Payment Method *
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-all ${
                    paymentMethod === "CASH"
                      ? "border-[var(--color-primary)] bg-blue-50/70 ring-1 ring-[var(--color-primary)] dark:bg-blue-950/30"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="CASH"
                    checked={paymentMethod === "CASH"}
                    onChange={() => setPaymentMethod("CASH")}
                    className="accent-[var(--color-primary)]"
                  />
                  <Wallet className="h-4 w-4 text-emerald-600" />
                  <div>
                    <p className="text-xs font-bold">Cash on Delivery</p>
                    <p className="text-[11px] text-slate-500">
                      Pay when you receive
                    </p>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-all ${
                    paymentMethod === "BKASH"
                      ? "border-[var(--color-primary)] bg-blue-50/70 ring-1 ring-[var(--color-primary)] dark:bg-blue-950/30"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="BKASH"
                    checked={paymentMethod === "BKASH"}
                    onChange={() => setPaymentMethod("BKASH")}
                    className="accent-[var(--color-primary)]"
                  />
                  <CreditCard className="h-4 w-4 text-pink-600" />
                  <div>
                    <p className="text-xs font-bold">bKash / Online</p>
                    <p className="text-[11px] text-slate-500">
                      Mobile wallet payment
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor="checkout-note"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Delivery Note (Optional)
              </label>
              <input
                id="checkout-note"
                type="text"
                value={courierNote}
                onChange={(e) => setCourierNote(e.target.value)}
                placeholder="Call before delivery, landmark, etc."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || cart.length === 0}
              className="w-full rounded-xl bg-[var(--color-primary)] py-3.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting
                ? "Confirming Order..."
                : `Confirm Order (${formatBdt(grandTotal)})`}
            </button>
          </form>

          {/* Order Summary */}
          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">
              Order Summary ({cart.reduce((s, c) => s + c.quantity, 0)} items)
            </h2>

            {cart.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
                <Package className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs text-slate-500">
                  Your bag is empty.
                </p>
                <Link
                  href="/shop"
                  className="mt-3 inline-block text-xs font-semibold text-[var(--color-primary)] hover:underline"
                >
                  Browse Products &rarr;
                </Link>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {cart.map((item) => (
                  <li
                    key={item.variantId}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">
                        {item.productName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.variantLabel ? `${item.variantLabel} • ` : ""}
                        {formatBdt(item.unitPrice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          updateStorefrontCartQty(cart, item.variantId, -1)
                        }
                        className="rounded-md border border-slate-200 p-1 hover:bg-slate-50 dark:border-slate-700"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-bold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() =>
                          updateStorefrontCartQty(cart, item.variantId, 1)
                        }
                        className="rounded-md border border-slate-200 p-1 hover:bg-slate-50 dark:border-slate-700"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove item"
                        onClick={() =>
                          saveStorefrontCart(
                            cart.filter((c) => c.variantId !== item.variantId)
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Promo Code Box */}
            <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              {appliedCoupon ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                    <Tag className="h-3.5 w-3.5" />
                    <span className="font-mono font-bold">{appliedCoupon.code}</span>
                    <span>applied (-{formatBdt(discountAmount)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleRemovePromo}
                    className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                    aria-label="Remove promo code"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={() => setPromoOpen((o) => !o)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] hover:underline"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    Have a promo code?
                  </button>
                  {promoOpen && (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) =>
                            setPromoInput(e.target.value.toUpperCase())
                          }
                          placeholder="Enter code (e.g. VIP300)"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs uppercase focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          disabled={isValidatingPromo || !promoInput.trim()}
                          onClick={handleApplyPromo}
                          className="shrink-0 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
                        >
                          {isValidatingPromo ? "..." : "Apply"}
                        </button>
                      </div>
                      {promoError && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {promoError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatBdt(subtotal)}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Promo ({appliedCoupon?.code})</span>
                  <span className="font-semibold">
                    -{formatBdt(discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Delivery ({deliveryInfo.label})</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatBdt(deliveryCharge)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
                <span>Total</span>
                <span>{formatBdt(grandTotal)}</span>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </StorefrontShell>
  );
}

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

const DELIVERY_FEES: Record<
  DeliveryArea,
  { label: string; fee: number; eta: string; city: string }
> = {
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

      // Notify any open dashboard tabs immediately about the new online order
      try {
        const orderPayload = {
          id: res.data.id,
          invoiceNumber:
            res.data.invoiceNumber || res.data.invoiceNo || res.data.id,
          customerName: res.data.customerName || cleanName,
          grandTotal: Number(res.data.grandTotal ?? grandTotal),
          createdAt: res.data.createdAt || new Date().toISOString(),
        };
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel("cartsync-online-orders");
          ch.postMessage(orderPayload);
          ch.close();
        }
        localStorage.setItem(
          "cartsync_latest_online_order_event",
          JSON.stringify(orderPayload)
        );
      } catch {
        // Ignore broadcast/storage errors
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (placedOrder) {
    const orderInvoice =
      placedOrder.invoiceNumber || placedOrder.invoiceNo || placedOrder.id;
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
        <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
          <div className="rounded-2xl border border-[#C8A97E]/30 bg-[#141416] p-6 shadow-2xl sm:p-8">
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-[#C8A97E]" />
              <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C8A97E]">
                RESERVATION COMPLETE
              </p>
              <h1 className="mt-1 font-serif text-3xl font-normal text-[#F5F3EF]">
                Order Confirmed
              </h1>
              <p className="mt-2 text-sm text-[#9A958E]">
                Thank you, {placedOrder.customerName || customerName}. Your
                order has been received and showroom stock has been reserved.
              </p>
            </div>

            <div className="mt-6 grid gap-3 rounded-xl border border-white/10 bg-[#0B0B0C] p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[#9A958E]">Order / Invoice ID</p>
                <p className="mt-1 font-mono text-base font-semibold text-[#F5F3EF]">
                  {orderInvoice}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-[#9A958E]">Payment Method</p>
                <p className="mt-1 font-semibold text-[#C8A97E]">
                  {placedOrder.paymentMethod === "BKASH"
                    ? "bKash / Online"
                    : "Cash on Delivery"}
                </p>
              </div>
            </div>

            {orderItems.length > 0 && (
              <div className="mt-6">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9A958E]">
                  Items Summary
                </h2>
                <ul className="mt-2 divide-y divide-white/10 text-xs">
                  {orderItems.map((item, idx) => (
                    <li
                      key={`${item.productName}-${idx}`}
                      className="flex items-center justify-between py-3"
                    >
                      <div>
                        <p className="font-medium text-[#F5F3EF]">
                          {item.productName}{" "}
                          <span className="text-[#9A958E]">
                            &times; {item.quantity}
                          </span>
                        </p>
                        {item.variantLabel && (
                          <p className="text-[11px] text-[#9A958E]">
                            {item.variantLabel}
                          </p>
                        )}
                      </div>
                      <span className="font-semibold tabular-nums text-[#F5F3EF]">
                        {formatBdt(item.unitPrice * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-xs tabular-nums">
                  <div className="flex justify-between text-[#9A958E]">
                    <span>Delivery Charge</span>
                    <span>
                      {formatBdt(
                        placedOrder.deliveryCharge ?? confirmedDeliveryFee
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-[#F5F3EF]">
                    <span>Grand Total</span>
                    <span className="text-[#C8A97E]">
                      {formatBdt(placedOrder.grandTotal)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link
                href={`/track-order?invoice=${encodeURIComponent(orderInvoice)}`}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#C8A97E] px-6 py-3 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92]"
              >
                <Truck className="h-4 w-4" />
                Track Order
              </Link>
              <Link
                href="/shop"
                className="inline-flex items-center justify-center rounded-full border border-white/15 px-6 py-3 text-xs font-medium text-[#F5F3EF] transition-colors hover:border-[#C8A97E]/60 hover:text-[#C8A97E]"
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
    <StorefrontShell hideMobileCartBar>
      <main className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 pb-24 sm:px-6 sm:py-10 lg:px-8 lg:pb-12">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 sm:mb-8">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#9A958E] transition-colors hover:text-[#C8A97E]"
          >
            <ArrowLeft className="h-4 w-4" />
            Continue Shopping
          </Link>
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A97E]">
            <ShoppingBag className="h-4 w-4" />
            One-Page Checkout
          </span>
        </div>

        <div className="grid gap-6 sm:gap-8 lg:grid-cols-12">
          {/* Checkout Form */}
          <form
            onSubmit={handleSubmit}
            className="min-w-0 space-y-6 rounded-2xl border border-white/[0.08] bg-[#141416] p-4 sm:p-8 lg:col-span-7"
          >
            <div className="border-b border-white/10 pb-4">
              <h1 className="font-serif text-2xl font-normal text-[#F5F3EF] sm:text-3xl">
                Delivery &amp; Payment
              </h1>
              <p className="mt-1 text-xs text-[#9A958E]">
                Complete your order in under 30 seconds — no account required.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="checkout-name"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#9A958E]"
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
                  className="w-full rounded-xl border border-white/10 bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F5F3EF] placeholder:text-[#9A958E]/60 focus:border-[#C8A97E] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#9A958E]"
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
                  className="w-full rounded-xl border border-white/10 bg-[#0B0B0C] px-4 py-2.5 font-mono text-sm text-[#F5F3EF] placeholder:text-[#9A958E]/60 focus:border-[#C8A97E] focus:outline-none"
                />
              </div>
            </div>

            {/* Delivery Area Radio Cards */}
            <div>
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#9A958E]">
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
                          ? "border-[#C8A97E] bg-[#C8A97E]/10"
                          : "border-white/10 bg-[#0B0B0C] hover:border-white/25"
                      }`}
                    >
                      <input
                        type="radio"
                        name="deliveryArea"
                        value={key}
                        checked={selected}
                        onChange={() => setDeliveryArea(key)}
                        className="mt-1 accent-[#C8A97E]"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#F5F3EF]">
                          <span className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#C8A97E]" />
                            {opt.label}
                          </span>
                          <span className="tabular-nums text-[#C8A97E]">
                            {formatBdt(opt.fee)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#9A958E]">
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
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#9A958E]"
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
                className="w-full rounded-xl border border-white/10 bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F5F3EF] placeholder:text-[#9A958E]/60 focus:border-[#C8A97E] focus:outline-none"
              />
            </div>

            {/* Payment Method Radio Cards */}
            <div>
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#9A958E]">
                Payment Method *
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-all ${
                    paymentMethod === "CASH"
                      ? "border-[#C8A97E] bg-[#C8A97E]/10"
                      : "border-white/10 bg-[#0B0B0C] hover:border-white/25"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="CASH"
                    checked={paymentMethod === "CASH"}
                    onChange={() => setPaymentMethod("CASH")}
                    className="accent-[#C8A97E]"
                  />
                  <Wallet className="h-4 w-4 text-[#C8A97E]" />
                  <div>
                    <p className="text-xs font-semibold text-[#F5F3EF]">
                      Cash on Delivery
                    </p>
                    <p className="text-[11px] text-[#9A958E]">
                      Pay when you receive
                    </p>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-all ${
                    paymentMethod === "BKASH"
                      ? "border-[#C8A97E] bg-[#C8A97E]/10"
                      : "border-white/10 bg-[#0B0B0C] hover:border-white/25"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="BKASH"
                    checked={paymentMethod === "BKASH"}
                    onChange={() => setPaymentMethod("BKASH")}
                    className="accent-[#C8A97E]"
                  />
                  <CreditCard className="h-4 w-4 text-[#C8A97E]" />
                  <div>
                    <p className="text-xs font-semibold text-[#F5F3EF]">
                      bKash / Online
                    </p>
                    <p className="text-[11px] text-[#9A958E]">
                      Mobile wallet payment
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor="checkout-note"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#9A958E]"
              >
                Delivery Note (Optional)
              </label>
              <input
                id="checkout-note"
                type="text"
                value={courierNote}
                onChange={(e) => setCourierNote(e.target.value)}
                placeholder="Call before delivery, landmark, etc."
                className="w-full rounded-xl border border-white/10 bg-[#0B0B0C] px-4 py-2.5 text-sm text-[#F5F3EF] placeholder:text-[#9A958E]/60 focus:border-[#C8A97E] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || cart.length === 0}
              className="w-full rounded-full bg-[#C8A97E] py-3.5 text-sm font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting
                ? "Confirming Order..."
                : `Confirm Order (${formatBdt(grandTotal)})`}
            </button>
          </form>

          {/* Order Summary */}
          <aside className="h-fit min-w-0 rounded-2xl border border-white/[0.08] bg-[#141416] p-4 sm:p-6 lg:col-span-5">
            <h2 className="font-serif text-xl font-normal text-[#F5F3EF]">
              Order Summary ({cart.reduce((s, c) => s + c.quantity, 0)} items)
            </h2>

            {cart.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-white/10 bg-[#0B0B0C]/60 p-6 text-center">
                <Package className="mx-auto h-8 w-8 text-[#9A958E]/40" />
                <p className="mt-2 text-xs text-[#9A958E]">
                  Your bag is empty.
                </p>
                <Link
                  href="/shop"
                  className="mt-3 inline-block text-xs font-medium text-[#C8A97E] hover:underline"
                >
                  Browse Collection &rarr;
                </Link>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-white/10">
                {cart.map((item) => (
                  <li
                    key={item.variantId}
                    className="flex items-center justify-between gap-3 py-3.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[#F5F3EF]">
                        {item.productName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#9A958E]">
                        {item.variantLabel ? `${item.variantLabel} • ` : ""}
                        <span className="tabular-nums text-[#C8A97E]">
                          {formatBdt(item.unitPrice)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          updateStorefrontCartQty(cart, item.variantId, -1)
                        }
                        className="rounded-full border border-white/10 bg-[#0B0B0C] p-1 text-[#9A958E] hover:text-[#F5F3EF]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-semibold tabular-nums text-[#F5F3EF]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() =>
                          updateStorefrontCartQty(cart, item.variantId, 1)
                        }
                        className="rounded-full border border-white/10 bg-[#0B0B0C] p-1 text-[#9A958E] hover:text-[#F5F3EF]"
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
                        className="rounded-full p-1 text-[#9A958E] hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Promo Code Box */}
            <div className="mt-4 border-t border-white/10 pt-4">
              {appliedCoupon ? (
                <div className="flex items-center justify-between rounded-xl border border-[#C8A97E]/40 bg-[#C8A97E]/10 px-3.5 py-2.5 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-[#C8A97E]">
                    <Tag className="h-3.5 w-3.5" />
                    <span className="font-mono font-semibold">
                      {appliedCoupon.code}
                    </span>
                    <span>applied (-{formatBdt(discountAmount)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleRemovePromo}
                    className="rounded-full p-0.5 text-[#C8A97E] hover:bg-[#C8A97E]/20"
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
                    className="flex items-center gap-1.5 text-xs font-medium text-[#C8A97E] hover:underline"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    Have a promo code?
                  </button>
                  {promoOpen && (
                    <div className="mt-2.5 space-y-1.5">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) =>
                            setPromoInput(e.target.value.toUpperCase())
                          }
                          placeholder="Enter code (e.g. VIP300)"
                          className="w-full rounded-full border border-white/10 bg-[#0B0B0C] px-4 py-2 font-mono text-xs uppercase text-[#F5F3EF] placeholder:text-[#9A958E]/60 focus:border-[#C8A97E] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isValidatingPromo || !promoInput.trim()}
                          onClick={handleApplyPromo}
                          className="shrink-0 rounded-full bg-[#C8A97E] px-4 py-2 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] disabled:opacity-40"
                        >
                          {isValidatingPromo ? "..." : "Apply"}
                        </button>
                      </div>
                      {promoError && (
                        <p className="text-[11px] font-medium text-rose-400">
                          {promoError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs tabular-nums">
              <div className="flex justify-between text-[#9A958E]">
                <span>Subtotal</span>
                <span className="font-medium text-[#F5F3EF]">
                  {formatBdt(subtotal)}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#C8A97E]">
                  <span>Promo ({appliedCoupon?.code})</span>
                  <span className="font-semibold">
                    -{formatBdt(discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#9A958E]">
                <span>Delivery ({deliveryInfo.label})</span>
                <span className="font-medium text-[#F5F3EF]">
                  {formatBdt(deliveryCharge)}
                </span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-3 text-base font-semibold text-[#F5F3EF]">
                <span>Total</span>
                <span className="text-[#C8A97E]">{formatBdt(grandTotal)}</span>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Sticky Mobile Order Bar */}
      {!placedOrder && cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#141416]/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-[#9A958E]">Payable Total</p>
              <p className="text-base font-semibold tabular-nums text-[#C8A97E]">
                {formatBdt(grandTotal)}
              </p>
            </div>
            <button
              type="button"
              disabled={isSubmitting || cart.length === 0}
              onClick={() => {
                const form = document.querySelector("form");
                form?.requestSubmit();
              }}
              className="inline-flex flex-1 items-center justify-center rounded-full bg-[#C8A97E] px-5 py-3 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting
                ? "Confirming Order..."
                : paymentMethod === "CASH"
                  ? "Order Now (Cash on Delivery)"
                  : "Order Now (bKash)"}
            </button>
          </div>
        </div>
      )}
    </StorefrontShell>
  );
}

"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Minus,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import type { ICategory } from "../../../../services/commerce/catalog.service";
import {
  getOrderByInvoiceAction,
  type IOrder,
} from "../../../../services/commerce/order.service";
import {
  findRecentStorefrontOrder,
  saveStorefrontCart,
  updateStorefrontCartQty,
  useStorefrontCart,
} from "./cart-store";
import { StorefrontTopBanner } from "./StorefrontTopBanner";

export interface StorefrontShellProps {
  children: React.ReactNode;
  brandName?: string;
  tagline?: string;
  categories?: ICategory[];
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  selectedCategoryId?: string;
  onSelectCategory?: (categoryId: string) => void;
  isCartOpen?: boolean;
  onCartOpenChange?: (open: boolean) => void;
}

const emptySubscribe = () => () => {};
const getClientYear = () => new Date().getFullYear();
const getServerYear = () => 2026;

export function StorefrontShell({
  children,
  brandName = siteConfig.appName,
  tagline = siteConfig.tagline,
  categories = [],
  searchValue,
  onSearchChange,
  selectedCategoryId,
  onSelectCategory,
  isCartOpen: controlledCartOpen,
  onCartOpenChange,
}: StorefrontShellProps) {
  const router = useRouter();
  const cart = useStorefrontCart();
  const [internalCartOpen, setInternalCartOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [trackInvoice, setTrackInvoice] = useState("");
  const [trackOrder, setTrackOrder] = useState<IOrder | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const currentYear = useSyncExternalStore(
    emptySubscribe,
    getClientYear,
    getServerYear
  );

  const isDrawerOpen = controlledCartOpen ?? internalCartOpen;
  const setDrawerOpen = (open: boolean) => {
    setInternalCartOpen(open);
    onCartOpenChange?.(open);
  };

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const activeSearch = searchValue !== undefined ? searchValue : localSearch;

  const handleSearchInput = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val);
    } else {
      setLocalSearch(val);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSearchChange) {
      const q = localSearch.trim();
      router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
    }
  };

  const handleCategoryClick = (catId: string) => {
    if (onSelectCategory) {
      onSelectCategory(catId);
    } else {
      router.push(
        catId === "ALL" ? "/shop" : `/shop?category=${encodeURIComponent(catId)}`
      );
    }
  };

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const inv = trackInvoice.trim();
    if (!inv) return;
    setIsTracking(true);
    setTrackError(null);
    setTrackOrder(null);
    try {
      const res = await getOrderByInvoiceAction(inv);
      if (res.success && res.data) {
        setTrackOrder(res.data);
        return;
      }
      const localMatch = findRecentStorefrontOrder(inv);
      if (localMatch) {
        setTrackOrder(localMatch);
        return;
      }
      setTrackError(
        res.message || "No order found for that invoice number."
      );
    } finally {
      setIsTracking(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Live Storefront Offer Banner */}
      <StorefrontTopBanner />

      {/* Top Announcement Strip */}
      <div className="bg-slate-900 px-4 py-1.5 text-center text-[11px] font-medium text-slate-200 dark:bg-slate-900/90">
        Fast Nationwide Delivery &bull; Cash on Delivery Available &bull; Inside Dhaka ৳70 / Outside Dhaka ৳130
      </div>

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/shop" className="flex shrink-0 items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold text-white shadow-xs"
              style={{ backgroundColor: "var(--color-primary)" }}
            >
              <ShoppingBag className="h-5 w-5" />
            </span>
            <div>
              <span className="block text-base font-bold tracking-tight">
                {brandName}
              </span>
              <span className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {tagline}
              </span>
            </div>
          </Link>

          {/* Live Search Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden max-w-md flex-1 md:block"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={activeSearch}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="Search panjabi, shirts, denim, SKUs..."
                aria-label="Search products"
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pr-4 pl-9 text-sm transition-colors focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </form>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setTrackModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Truck className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              <span className="hidden sm:inline">Track Order</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open shopping bag"
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <ShoppingBag className="h-4 w-4 text-[var(--color-primary)]" />
              <span>Bag</span>
              {totalItems > 0 && (
                <span className="rounded-full bg-[var(--color-primary)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Category Quick Links Bar */}
        {categories.length > 0 && (
          <div className="border-t border-slate-100 bg-white/80 dark:border-slate-800/80 dark:bg-slate-950/80">
            <div className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
              <button
                type="button"
                onClick={() => handleCategoryClick("ALL")}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  selectedCategoryId === "ALL"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                All Apparel
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryClick(cat.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    selectedCategoryId === cat.id
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Main Page Content */}
      <div className="flex-1">{children}</div>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: "var(--color-primary)" }}
              >
                <ShoppingBag className="h-4 w-4" />
              </span>
              <span className="text-base font-bold">{brandName}</span>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {tagline} Authentic showroom apparel with real-time size
              availability and fast nationwide delivery across Bangladesh.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Categories
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              {categories.slice(0, 5).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => handleCategoryClick(cat.id)}
                    className="hover:text-[var(--color-primary)]"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
              {categories.length === 0 && (
                <li>
                  <Link href="/shop" className="hover:text-[var(--color-primary)]">
                    Browse All Apparel
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Customer Care
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <li>
                <Link
                  href="/track-order"
                  className="hover:text-[var(--color-primary)]"
                >
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link
                  href="/shop/checkout"
                  className="hover:text-[var(--color-primary)]"
                >
                  Shopping Bag &amp; Checkout
                </Link>
              </li>
              <li>Inside Dhaka: ৳70 (1–2 Days)</li>
              <li>Outside Dhaka: ৳130 (2–4 Days)</li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Showroom &amp; Staff
            </h3>
            <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                100% Authentic Showroom Stock
              </p>
              <Link
                href="/signin"
                className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline"
              >
                Staff &amp; Admin Login
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          &copy; {currentYear} {brandName}. All rights reserved.
        </div>
      </footer>

      {/* Slide-Over Shopping Bag Drawer */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            role="dialog"
            aria-label="Shopping Bag"
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-[var(--color-primary)]" />
                <h2 className="text-base font-bold">
                  Shopping Bag ({totalItems})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close shopping bag"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Package className="h-12 w-12 text-slate-300 dark:text-slate-700" />
                  <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Your bag is empty
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Explore our collection and add your favorite styles.
                  </p>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="mt-4 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {cart.map((item) => (
                    <li
                      key={item.variantId}
                      className="flex items-start gap-3 py-4"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
                        {item.thumbnailUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.thumbnailUrl}
                            alt={item.productName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-slate-400">
                            <Package className="h-5 w-5" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {item.productName}
                        </p>
                        {item.variantLabel && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.variantLabel}
                          </p>
                        )}
                        <p className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                          {formatBdt(item.unitPrice)}
                        </p>

                        <div className="mt-2 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() =>
                                updateStorefrontCartQty(cart, item.variantId, -1)
                              }
                              className="p-1.5 text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2.5 text-xs font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() =>
                                updateStorefrontCartQty(cart, item.variantId, 1)
                              }
                              className="p-1.5 text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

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
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between text-sm font-bold">
                  <span>Subtotal</span>
                  <span>{formatBdt(subtotal)}</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Delivery charge calculated at checkout (৳70 Inside Dhaka / ৳130 Outside).
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <Link
                    href="/shop/checkout"
                    onClick={() => setDrawerOpen(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] py-3 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-90"
                  >
                    Proceed to Checkout
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Continue Shopping
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Track Order Modal */}
      {trackModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          onClick={() => setTrackModalOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Track Order"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="h-5 w-5 text-[var(--color-primary)]" />
                <h2 className="text-base font-bold">Track Your Order</h2>
              </div>
              <button
                type="button"
                onClick={() => setTrackModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Enter your Invoice Number (e.g. INV-...) to check order status.
            </p>

            <form onSubmit={handleTrackSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                required
                value={trackInvoice}
                onChange={(e) => setTrackInvoice(e.target.value)}
                placeholder="INV-20261217-0001"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                disabled={isTracking}
                className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {isTracking ? "..." : "Track"}
              </button>
            </form>

            {trackError && (
              <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {trackError}
              </div>
            )}

            {trackOrder && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold">
                    {trackOrder.invoiceNumber}
                  </span>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    {trackOrder.status}
                  </span>
                </div>
                <div className="mt-2 flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Customer</span>
                  <span className="font-medium">
                    {trackOrder.customerName || "Guest"}
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Total</span>
                  <span className="font-bold">
                    {formatBdt(trackOrder.grandTotal)}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-4 border-t border-slate-100 pt-3 text-right dark:border-slate-800">
              <Link
                href="/track-order"
                onClick={() => setTrackModalOpen(false)}
                className="text-xs font-semibold text-[var(--color-primary)] hover:underline"
              >
                Open Full Order Tracker &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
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
import { StorefrontImage } from "./StorefrontImage";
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
  hideMobileCartBar?: boolean;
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
  onSelectCategory,
  isCartOpen: controlledCartOpen,
  onCartOpenChange,
  hideMobileCartBar = false,
}: StorefrontShellProps) {
  const router = useRouter();
  const cart = useStorefrontCart();
  const [internalCartOpen, setInternalCartOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [trackInvoice, setTrackInvoice] = useState("");
  const [trackOrder, setTrackOrder] = useState<IOrder | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [vipContact, setVipContact] = useState("");
  const [vipJoined, setVipJoined] = useState(false);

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

  useEffect(() => {
    if (!isDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isDrawerOpen]);

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const FREE_DELIVERY_THRESHOLD = 2000;
  const freeDeliveryRemaining = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
  const freeDeliveryProgress = Math.min(
    100,
    Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100)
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
    const q = activeSearch.trim();
    if (!onSearchChange) {
      router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
    } else {
      const el = document.getElementById("catalog-grid");
      el?.scrollIntoView({ behavior: "smooth" });
    }
    setSearchOpen(false);
  };

  const handlePopularSearchClick = (term: string) => {
    handleSearchInput(term);
    setSearchOpen(false);
    if (!onSearchChange) {
      router.push(`/shop?q=${encodeURIComponent(term)}`);
    } else {
      const el = document.getElementById("catalog-grid");
      el?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const popularSearchTerms = useMemo(() => {
    const fromCategories = categories
      .map((c) => c.name.split("&")[0]?.trim())
      .filter((name): name is string => Boolean(name));
    const defaults = [
      "Panjabi",
      "Denim",
      "Overshirt",
      "Polo",
      "Jacket",
    ];
    return Array.from(new Set([...fromCategories, ...defaults])).slice(0, 6);
  }, [categories]);

  const handleCategoryClick = (catId: string) => {
    if (onSelectCategory) {
      onSelectCategory(catId);
      const el = document.getElementById("catalog-grid");
      el?.scrollIntoView({ behavior: "smooth" });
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

  const handleVipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vipContact.trim()) return;
    setVipJoined(true);
    setVipContact("");
    window.setTimeout(() => setVipJoined(false), 4000);
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#0B0B0C] text-[#F5F3EF] selection:bg-[#C8A97E] selection:text-[#0B0B0C]">
      {/* Top Offer Announcement Bar */}
      <StorefrontTopBanner />

      {/* Streamlined Single-Row Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-white/5 bg-[#0B0B0C]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Wide-tracked uppercase brand wordmark */}
          <Link
            href="/shop"
            className="flex shrink-0 items-center gap-2.5 font-serif text-lg font-medium uppercase tracking-[0.25em] text-[#F5F3EF] transition-colors hover:text-[#C8A97E]"
          >
            {siteConfig.logoMarkUrl && (
              <Image
                src={siteConfig.logoMarkUrl}
                alt={brandName}
                width={28}
                height={28}
                unoptimized
                className="h-7 w-7 rounded-md object-contain"
              />
            )}
            <span>{brandName}</span>
          </Link>

          {/* Center (Desktop): 4 Clean Minimal Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-8 md:flex"
          >
            <Link
              href="/shop"
              className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A958E] transition-colors hover:text-[#F5F3EF]"
            >
              Shop
            </Link>
            <Link
              href="/shop#catalog-grid"
              className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A958E] transition-colors hover:text-[#F5F3EF]"
            >
              New Arrivals
            </Link>
            <Link
              href="/shop#lookbook"
              className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A958E] transition-colors hover:text-[#F5F3EF]"
            >
              Lookbook
            </Link>
            <button
              type="button"
              onClick={() => setTrackModalOpen(true)}
              className="text-xs font-medium uppercase tracking-[0.16em] text-[#9A958E] transition-colors hover:text-[#F5F3EF]"
            >
              Track Order
            </button>
          </nav>

          {/* Right: Search Trigger, Mobile Track Icon & Shopping Bag */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open search"
              aria-expanded={searchOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#141416] text-[#F5F3EF] transition-colors hover:border-[#C8A97E]/50 hover:text-[#C8A97E]"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTrackModalOpen(true)}
              aria-label="Track order"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#141416] text-[#F5F3EF] transition-colors hover:border-[#C8A97E]/50 hover:text-[#C8A97E] md:hidden"
            >
              <Truck className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open shopping bag"
              className="relative inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-[#141416] px-3.5 text-xs font-medium text-[#F5F3EF] transition-colors hover:border-[#C8A97E]/50 hover:text-[#C8A97E]"
            >
              <ShoppingBag className="h-4 w-4 text-[#C8A97E]" />
              <span className="hidden sm:inline">Bag</span>
              {totalItems > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C8A97E] px-1.5 text-[10px] font-bold leading-none text-[#0B0B0C] tabular-nums">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Page Content */}
      <div className="flex-1">{children}</div>

      {/* Luxury Dark Footer */}
      <footer className="border-t border-white/10 bg-[#0B0B0C]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          {/* Top Row: Wordmark + VIP List */}
          <div className="flex flex-col justify-between gap-8 border-b border-white/10 pb-12 lg:flex-row lg:items-end">
            <div className="max-w-md">
              <span className="font-serif text-xl font-medium uppercase tracking-[0.25em] text-[#F5F3EF]">
                {brandName}
              </span>
              <p className="mt-3 text-sm leading-relaxed text-[#9A958E]">
                {tagline} Authentic showroom apparel curated with live size
                availability and nationwide Cash on Delivery across Bangladesh.
              </p>
            </div>

            <div className="w-full max-w-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A97E]">
                JOIN THE VIP LIST
              </p>
              <p className="mt-1 text-xs text-[#9A958E]">
                Receive private access to seasonal drops and showroom offers via
                email or WhatsApp.
              </p>
              <form onSubmit={handleVipSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={vipContact}
                  onChange={(e) => setVipContact(e.target.value)}
                  placeholder="Email or WhatsApp number (01XXX...)"
                  aria-label="Email or WhatsApp for VIP list"
                  className="flex-1 rounded-full border border-white/10 bg-[#141416] px-4 py-2.5 text-xs text-[#F5F3EF] placeholder:text-[#9A958E] focus:border-[#C8A97E] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Join VIP list"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#C8A97E] text-[#0B0B0C] transition-colors hover:bg-[#D6BA92]"
                >
                  {vipJoined ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                </button>
              </form>
              {vipJoined && (
                <p className="mt-2 text-xs text-[#C8A97E]">
                  Welcome to the VIP list. Watch for exclusive drop invitations.
                </p>
              )}
            </div>
          </div>

          {/* Bottom 4-Column Links */}
          <div className="grid gap-8 pt-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5F3EF]">
                Collections
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs text-[#9A958E]">
                <li>
                  <button
                    type="button"
                    onClick={() => handleCategoryClick("ALL")}
                    className="transition-colors hover:text-[#C8A97E]"
                  >
                    All Apparel
                  </button>
                </li>
                {categories.slice(0, 4).map((cat) => (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => handleCategoryClick(cat.id)}
                      className="transition-colors hover:text-[#C8A97E]"
                    >
                      {cat.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5F3EF]">
                Client Care
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs text-[#9A958E]">
                <li>
                  <Link
                    href="/shop/checkout"
                    className="transition-colors hover:text-[#C8A97E]"
                  >
                    Shopping Bag &amp; Checkout
                  </Link>
                </li>
                <li>Inside Dhaka: ৳70 (1–2 Days)</li>
                <li>Outside Dhaka: ৳130 (2–4 Days)</li>
                <li>7-Day Easy Size Exchange</li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5F3EF]">
                Track Order
              </h3>
              <ul className="mt-4 space-y-2.5 text-xs text-[#9A958E]">
                <li>
                  <Link
                    href="/track-order"
                    className="transition-colors hover:text-[#C8A97E]"
                  >
                    Full Order Tracker
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setTrackModalOpen(true)}
                    className="transition-colors hover:text-[#C8A97E]"
                  >
                    Quick Invoice Lookup
                  </button>
                </li>
                <li>Cash on Delivery &amp; bKash</li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5F3EF]">
                Showroom Info
              </h3>
              <div className="mt-4 space-y-2.5 text-xs text-[#9A958E]">
                <p className="flex items-center gap-2 text-[#F5F3EF]">
                  <ShieldCheck className="h-4 w-4 text-[#C8A97E]" />
                  100% Authentic Showroom Stock
                </p>
                <p>Live inventory synced directly with showroom shelves.</p>
                <Link
                  href="/signin"
                  className="inline-flex items-center gap-1.5 pt-1 font-medium text-[#C8A97E] transition-colors hover:text-[#D6BA92]"
                >
                  Staff &amp; Admin Portal
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-[11px] text-[#9A958E] sm:flex-row">
            <span>
              &copy; {currentYear} {brandName}. All rights reserved.
            </span>
            <span className="uppercase tracking-[0.18em] text-[#9A958E]/70">
              Dhaka &bull; Nationwide Delivery
            </span>
          </div>
        </div>
      </footer>

      {/* Slide-Over Shopping Bag Drawer */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end overflow-hidden bg-black/70 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            role="dialog"
            aria-label="Shopping Bag"
            className="flex h-dvh max-h-dvh w-full max-w-md flex-col bg-[#141416] text-[#F5F3EF] shadow-2xl sm:border-l sm:border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-6 sm:py-5">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#C8A97E]" />
                <h2 className="font-serif text-lg font-medium tracking-wide sm:text-xl">
                  Your Bag ({totalItems})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close shopping bag"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#9A958E] transition-colors hover:bg-white/5 hover:text-[#F5F3EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {cart.length > 0 && (
              <div className="shrink-0 border-b border-white/10 bg-[#0B0B0C]/60 px-4 py-2.5 sm:px-6 sm:py-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-[#9A958E]">
                    <Truck className="h-3.5 w-3.5 text-[#C8A97E]" />
                    {freeDeliveryRemaining > 0 ? (
                      <>
                        Add{" "}
                        <strong className="font-semibold tabular-nums text-[#F5F3EF]">
                          {formatBdt(freeDeliveryRemaining)}
                        </strong>{" "}
                        for complimentary delivery
                      </>
                    ) : (
                      <span className="font-medium text-[#C8A97E]">
                        Complimentary delivery unlocked
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-[#C8A97E]">
                    {freeDeliveryProgress}%
                  </span>
                </div>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#C8A97E] transition-all duration-300"
                    style={{ width: `${freeDeliveryProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-2 sm:px-6 sm:py-4">
              {cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Package className="h-12 w-12 text-[#9A958E]/40" />
                  <p className="mt-4 font-serif text-lg text-[#F5F3EF]">
                    Your bag is empty
                  </p>
                  <p className="mt-1 text-xs text-[#9A958E]">
                    Explore our collection and select your preferred pieces.
                  </p>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="mt-5 rounded-full bg-[#C8A97E] px-6 py-2.5 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92]"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  {cart.map((item) => (
                    <li
                      key={item.variantId}
                      className="flex items-start gap-3 py-3 sm:gap-3.5 sm:py-4"
                    >
                      <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#161618] sm:h-20 sm:w-16">
                        <StorefrontImage
                          src={item.thumbnailUrl}
                          alt={item.productName}
                          iconClassName="h-5 w-5"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#F5F3EF]">
                          {item.productName}
                        </p>
                        {item.variantLabel && (
                          <p className="mt-0.5 text-xs text-[#9A958E]">
                            {item.variantLabel}
                          </p>
                        )}
                        <p className="mt-1 text-xs font-semibold tabular-nums text-[#C8A97E]">
                          {formatBdt(item.unitPrice)}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-full border border-white/10 bg-[#0B0B0C]">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() =>
                                updateStorefrontCartQty(cart, item.variantId, -1)
                              }
                              className="p-1.5 text-[#9A958E] transition-colors hover:text-[#F5F3EF]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2.5 text-xs font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() =>
                                updateStorefrontCartQty(cart, item.variantId, 1)
                              }
                              className="p-1.5 text-[#9A958E] transition-colors hover:text-[#F5F3EF]"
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
                            className="rounded-full p-1.5 text-[#9A958E] transition-colors hover:text-rose-400"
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
              <div className="shrink-0 border-t border-white/10 bg-[#0B0B0C] px-4 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
                <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
                  <span className="text-[#9A958E]">Subtotal</span>
                  <span className="text-base text-[#C8A97E]">
                    {formatBdt(subtotal)}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#9A958E] sm:mt-1">
                  Promo codes can be applied at checkout.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:mt-4 sm:gap-2.5">
                  <Link
                    href="/shop/checkout"
                    onClick={() => setDrawerOpen(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C8A97E] py-2.5 text-sm font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] sm:py-3"
                  >
                    Proceed to Checkout
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="w-full rounded-full border border-white/10 bg-[#141416] py-2 text-xs font-medium text-[#F5F3EF] transition-colors hover:border-white/25 sm:py-2.5"
                  >
                    Continue Shopping
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Spotlight Search Modal with Popular Searches */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-24 backdrop-blur-sm sm:pt-28"
          onClick={() => setSearchOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setSearchOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-label="Search collection"
            className="w-full max-w-xl overflow-hidden rounded-xl border border-white/10 bg-[#141416] text-[#F5F3EF] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-3 border-b border-white/10 px-5 py-4"
            >
              <Search className="h-5 w-5 shrink-0 text-[#C8A97E]" />
              <input
                type="search"
                autoFocus
                value={activeSearch}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="Search garments, panjabi, shirts, outerwear..."
                aria-label="Search products"
                className="flex-1 bg-transparent text-sm text-[#F5F3EF] placeholder:text-[#9A958E] focus:outline-none sm:text-base"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="rounded-full p-1 text-[#9A958E] transition-colors hover:bg-white/5 hover:text-[#F5F3EF]"
              >
                <X className="h-4 w-4" />
              </button>
            </form>

            <div className="px-5 py-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9A958E]">
                POPULAR SEARCHES
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {popularSearchTerms.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handlePopularSearchClick(term)}
                    className="rounded-full border border-white/10 bg-[#0B0B0C]/70 px-3.5 py-1.5 text-xs font-medium text-[#F5F3EF]/85 transition-colors hover:border-[#C8A97E] hover:text-[#C8A97E]"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Track Order Modal */}
      {trackModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setTrackModalOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Track Order"
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#141416] p-6 text-[#F5F3EF] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Truck className="h-5 w-5 text-[#C8A97E]" />
                <h2 className="font-serif text-xl font-medium">
                  Track Your Order
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTrackModalOpen(false)}
                aria-label="Close track order modal"
                className="rounded-full p-1.5 text-[#9A958E] hover:bg-white/5 hover:text-[#F5F3EF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[#9A958E]">
              Enter your Invoice Number (e.g. INV-...) to check live fulfillment
              status.
            </p>

            <form onSubmit={handleTrackSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                required
                value={trackInvoice}
                onChange={(e) => setTrackInvoice(e.target.value)}
                placeholder="INV-20261217-0001"
                className="flex-1 rounded-full border border-white/10 bg-[#0B0B0C] px-4 py-2 font-mono text-xs text-[#F5F3EF] placeholder:text-[#9A958E] focus:border-[#C8A97E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isTracking}
                className="rounded-full bg-[#C8A97E] px-5 py-2 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] disabled:opacity-50"
              >
                {isTracking ? "..." : "Track"}
              </button>
            </form>

            {trackError && (
              <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {trackError}
              </div>
            )}

            {trackOrder && (
              <div className="mt-4 rounded-xl border border-white/10 bg-[#0B0B0C] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#F5F3EF]">
                    {trackOrder.invoiceNumber}
                  </span>
                  <span className="rounded-full border border-[#C8A97E]/40 bg-[#C8A97E]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#C8A97E]">
                    {trackOrder.status}
                  </span>
                </div>
                <div className="mt-2.5 flex justify-between text-[#9A958E]">
                  <span>Customer</span>
                  <span className="font-medium text-[#F5F3EF]">
                    {trackOrder.customerName || "Guest"}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between text-[#9A958E]">
                  <span>Total</span>
                  <span className="font-semibold tabular-nums text-[#C8A97E]">
                    {formatBdt(trackOrder.grandTotal)}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-5 border-t border-white/10 pt-3 text-right">
              <Link
                href="/track-order"
                onClick={() => setTrackModalOpen(false)}
                className="text-xs font-medium text-[#C8A97E] hover:underline"
              >
                Open Full Order Tracker &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Mobile Bottom Bar (Cart Summary) */}
      {cart.length > 0 && !isDrawerOpen && !hideMobileCartBar && (
        <div className="fixed inset-x-3 bottom-3 z-40 md:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="View shopping bag"
            className="flex w-full items-center justify-between rounded-full border border-white/15 bg-[#141416]/95 px-5 py-3.5 text-xs font-semibold text-[#F5F3EF] shadow-2xl backdrop-blur-md transition-transform active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5">
              <ShoppingBag className="h-4 w-4 text-[#C8A97E]" />
              <span>
                View Bag ({totalItems} {totalItems === 1 ? "item" : "items"})
                &bull;{" "}
                <span className="font-semibold tabular-nums text-[#C8A97E]">
                  {formatBdt(subtotal)}
                </span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 text-[#C8A97E]" />
          </button>
        </div>
      )}
    </div>
  );
}

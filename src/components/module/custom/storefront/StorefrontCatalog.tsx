"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Package,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Truck,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import type {
  IBrand,
  ICategory,
  IProduct,
  IProductVariant,
} from "../../../../services/commerce/catalog.service";
import { getOnlineAvailabilityAction } from "../../../../services/commerce/storefront.service";

export interface StorefrontCartItem {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  thumbnailUrl?: string | null;
}

export const STOREFRONT_CART_KEY = `${siteConfig.appSlug}_storefront_cart`;
const STOREFRONT_CART_EVENT = "cartsync-storefront-cart";
const EMPTY_CART: StorefrontCartItem[] = [];
let cachedCartRaw: string | null = null;
let cachedCartParsed: StorefrontCartItem[] = EMPTY_CART;

function getCartSnapshot(): StorefrontCartItem[] {
  try {
    const raw = localStorage.getItem(STOREFRONT_CART_KEY);
    if (raw === cachedCartRaw) return cachedCartParsed;
    cachedCartRaw = raw;
    cachedCartParsed = raw ? (JSON.parse(raw) as StorefrontCartItem[]) : EMPTY_CART;
    return cachedCartParsed;
  } catch {
    return EMPTY_CART;
  }
}

function getServerCartSnapshot(): StorefrontCartItem[] {
  return EMPTY_CART;
}

function subscribeCart(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(STOREFRONT_CART_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(STOREFRONT_CART_EVENT, handler);
  };
}

export function saveStorefrontCart(items: StorefrontCartItem[]) {
  try {
    localStorage.setItem(STOREFRONT_CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(STOREFRONT_CART_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export interface StorefrontCatalogProps {
  products: IProduct[];
  categories: ICategory[];
  brands: IBrand[];
  enablePosTerminal: boolean;
}

const SIZE_FILTERS = ["ALL", "XS", "S", "M", "L", "XL", "XXL", "3XL"];

export function StorefrontCatalog({
  products,
  categories,
  brands,
  enablePosTerminal,
}: StorefrontCatalogProps) {
  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [selectedBrandId, setSelectedBrandId] = useState<string>("ALL");
  const [selectedSizeFilter, setSelectedSizeFilter] = useState<string>("ALL");
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, string>
  >({});
  const [liveStockMap, setLiveStockMap] = useState<
    Record<string, { availableStock: number; inStock: boolean }>
  >({});
  const [addingVariantId, setAddingVariantId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const cart = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot
  );

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((product) => {
      const catId =
        product.categoryId ??
        (typeof product.category === "object" && product.category
          ? product.category.id
          : undefined);
      const bId =
        product.brandId ??
        (typeof product.brand === "object" && product.brand
          ? product.brand.id
          : undefined);

      if (selectedCategoryId !== "ALL" && catId !== selectedCategoryId) {
        return false;
      }
      if (selectedBrandId !== "ALL" && bId !== selectedBrandId) {
        return false;
      }
      if (selectedSizeFilter !== "ALL") {
        const hasSize = (product.variants ?? []).some((v) => {
          const sz = (v.attributes?.size ?? v.size ?? "").toUpperCase();
          return sz === selectedSizeFilter;
        });
        if (!hasSize) return false;
      }
      if (!q) return true;
      const catName =
        typeof product.category === "object" && product.category
          ? product.category.name.toLowerCase()
          : typeof product.category === "string"
            ? product.category.toLowerCase()
            : "";
      const brandName =
        typeof product.brand === "object" && product.brand
          ? product.brand.name.toLowerCase()
          : typeof product.brand === "string"
            ? product.brand.toLowerCase()
            : "";
      return (
        product.name.toLowerCase().includes(q) ||
        catName.includes(q) ||
        brandName.includes(q) ||
        (product.variants ?? []).some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            (v.barcode?.toLowerCase().includes(q) ?? false)
        )
      );
    });
  }, [
    products,
    search,
    selectedCategoryId,
    selectedBrandId,
    selectedSizeFilter,
  ]);

  const handleSelectSize = async (productId: string, variant: IProductVariant) => {
    const variantId = variant.id ?? variant.sku;
    setSelectedVariants((prev) => ({ ...prev, [productId]: variantId }));
    const res = await getOnlineAvailabilityAction(variantId);
    if (res.success && res.data) {
      setLiveStockMap((prev) => ({
        ...prev,
        [variantId]: {
          availableStock: res.data!.availableStock,
          inStock: res.data!.inStock,
        },
      }));
    }
  };

  const handleAddToCart = async (
    product: IProduct,
    variant: IProductVariant
  ) => {
    const variantId = variant.id ?? variant.sku;
    setAddingVariantId(variantId);
    setToast(null);
    try {
      const availRes = await getOnlineAvailabilityAction(variantId);
      if (availRes.success && availRes.data) {
        setLiveStockMap((prev) => ({
          ...prev,
          [variantId]: {
            availableStock: availRes.data!.availableStock,
            inStock: availRes.data!.inStock,
          },
        }));
        if (!availRes.data.inStock) {
          setToast({
            type: "err",
            text: `"${product.name}" (${variant.attributes?.size ?? variant.size ?? "Selected size"}) is out of stock online.`,
          });
          return;
        }
      }

      const price =
        typeof variant.discountPrice === "number" &&
        variant.discountPrice > 0 &&
        variant.discountPrice < variant.sellingPrice
          ? variant.discountPrice
          : variant.sellingPrice;

      const label = [
        variant.attributes?.size ?? variant.size,
        variant.attributes?.color ?? variant.color,
      ]
        .filter(Boolean)
        .join(" / ");

      const existing = cart.find((c) => c.variantId === variantId);
      const nextCart = existing
        ? cart.map((c) =>
            c.variantId === variantId ? { ...c, quantity: c.quantity + 1 } : c
          )
        : [
            ...cart,
            {
              variantId,
              productId: product.id,
              productName: product.name,
              sku: variant.sku,
              variantLabel: label,
              unitPrice: price,
              quantity: 1,
              thumbnailUrl: product.thumbnailUrl || product.imageUrl,
            },
          ];

      saveStorefrontCart(nextCart);
      setToast({
        type: "ok",
        text: `Added "${product.name}"${label ? ` (${label})` : ""} to bag.`,
      });
      setTimeout(() => setToast(null), 2200);
    } finally {
      setAddingVariantId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold text-white shadow-xs"
              style={{ backgroundColor: "var(--color-primary)" }}
            >
              <ShoppingBag className="h-5 w-5" />
            </span>
            <div>
              <span className="block text-base font-bold tracking-tight">
                {siteConfig.appName}
              </span>
              <span className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {siteConfig.tagline}
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/shop"
              className="hidden text-xs font-semibold text-slate-600 hover:text-slate-900 sm:inline dark:text-slate-300"
            >
              Shop
            </Link>
            <Link
              href="/track-order"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Truck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Track Order</span>
            </Link>
            <Link
              href="/checkout"
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <ShoppingCart className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              <span>Bag</span>
              {totalCartItems > 0 && (
                <span className="rounded-full bg-[var(--color-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {totalCartItems}
                </span>
              )}
            </Link>
            {enablePosTerminal && (
              <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 lg:inline-flex dark:bg-emerald-950/50 dark:text-emerald-300">
                <Store className="h-3 w-3" />
                POS Active
              </span>
            )}
            <Link
              href="/signin"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            >
              <span>Staff Login</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[var(--color-primary)] dark:bg-blue-950/50">
              <Tag className="h-3.5 w-3.5" />
              {siteConfig.tagline}
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Apparel & Clothing Storefront
            </h1>
            <p className="mt-2.5 text-sm text-slate-600 sm:text-base dark:text-slate-400">
              Browse live size availability synced across all{" "}
              {siteConfig.appName} retail stores and warehouses.
            </p>
          </div>

          {/* Search & Filters */}
          <div className="mt-6 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search garments, brands, SKUs..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-4 pl-9 text-sm focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {categories.length > 0 && (
                  <select
                    value={selectedCategoryId}
                    onChange={(e) => setSelectedCategoryId(e.target.value)}
                    aria-label="Filter by category"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                )}

                {brands.length > 0 && (
                  <select
                    value={selectedBrandId}
                    onChange={(e) => setSelectedBrandId(e.target.value)}
                    aria-label="Filter by brand"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="ALL">All Brands</option>
                    {brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Size Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-500">
                Size:
              </span>
              {SIZE_FILTERS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSelectedSizeFilter(sz)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    selectedSizeFilter === sz
                      ? "bg-[var(--color-primary)] text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {sz === "ALL" ? "All Sizes" : sz}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {toast && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold ${
              toast.type === "ok"
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {toast.text}
          </div>
        </div>
      )}

      {/* Catalog Grid */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <Package className="h-10 w-10 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold">
              No garments found
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Try adjusting your size, category, or search filters.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const variants = product.variants ?? [];
              const selectedVarId = selectedVariants[product.id];
              const activeVariant =
                variants.find((v) => (v.id ?? v.sku) === selectedVarId) ??
                variants[0];
              const activeVarKey = activeVariant
                ? activeVariant.id ?? activeVariant.sku
                : "";
              const liveAvail = activeVarKey
                ? liveStockMap[activeVarKey]
                : undefined;

              const sellingPrice = activeVariant?.sellingPrice ?? 0;
              const discountPrice = activeVariant?.discountPrice;
              const hasDiscount =
                typeof discountPrice === "number" &&
                discountPrice > 0 &&
                discountPrice < sellingPrice;
              const thumb = product.thumbnailUrl || product.imageUrl;
              const catName =
                typeof product.category === "object" && product.category
                  ? product.category.name
                  : typeof product.category === "string"
                    ? product.category
                    : "Apparel";
              const colorAttr =
                activeVariant?.attributes?.color ?? activeVariant?.color;
              const detailHref = `/shop/${encodeURIComponent(
                product.slug || product.id
              )}`;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                >
                  <Link
                    href={detailHref}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
                  >
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumb}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                        <Package className="h-10 w-10" />
                      </div>
                    )}
                    {colorAttr && (
                      <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-800 shadow-xs">
                        {colorAttr}
                      </span>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span className="truncate">{catName}</span>
                      {liveAvail && (
                        <span
                          className={`font-semibold ${
                            liveAvail.inStock
                              ? "text-emerald-600"
                              : "text-red-500"
                          }`}
                        >
                          {liveAvail.inStock
                            ? `${liveAvail.availableStock} left`
                            : "Out of stock"}
                        </span>
                      )}
                    </div>

                    <Link
                      href={detailHref}
                      className="mt-1 line-clamp-1 text-sm font-semibold text-slate-900 hover:text-[var(--color-primary)] dark:text-slate-100"
                    >
                      {product.name}
                    </Link>

                    {/* Interactive Size Selector Buttons */}
                    {variants.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {variants.map((v) => {
                          const vKey = v.id ?? v.sku;
                          const isSelected = vKey === activeVarKey;
                          const sizeLabel =
                            v.attributes?.size ?? v.size ?? v.name ?? "STD";
                          return (
                            <button
                              key={vKey}
                              type="button"
                              onClick={() => handleSelectSize(product.id, v)}
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                isSelected
                                  ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {sizeLabel}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-auto pt-4">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {formatBdt(hasDiscount ? discountPrice : sellingPrice)}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatBdt(sellingPrice)}
                          </span>
                        )}
                      </div>

                      {activeVariant && (
                        <button
                          type="button"
                          disabled={addingVariantId === activeVarKey}
                          onClick={() =>
                            handleAddToCart(product, activeVariant)
                          }
                          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          {addingVariantId === activeVarKey
                            ? "Checking Stock..."
                            : "Add to Bag"}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
        {siteConfig.appName} — {siteConfig.tagline}
      </footer>
    </div>
  );
}

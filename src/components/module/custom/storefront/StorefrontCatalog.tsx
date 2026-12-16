"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownUp,
  BadgePercent,
  CheckCircle2,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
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
import {
  getProductTotalStock,
  getVariantAvailableStock,
} from "../../../../lib/storefront-stock";
import {
  addItemToStorefrontCart,
  getVariantColor,
  getVariantLabel,
  getVariantPricing,
  getVariantSize,
  useStorefrontCart,
} from "./cart-store";
import { StorefrontShell } from "./StorefrontShell";

export interface StorefrontCatalogProps {
  products: IProduct[];
  categories: ICategory[];
  brands: IBrand[];
  enablePosTerminal?: boolean;
  brandName?: string;
  tagline?: string;
  initialSearch?: string;
  initialCategoryId?: string;
}

type SortOption = "newest" | "price-asc" | "price-desc";

const SIZE_FILTERS = ["ALL", "S", "M", "L", "XL", "XXL"];

export function StorefrontCatalog({
  products,
  categories,
  brands,
  brandName = siteConfig.appName,
  tagline = siteConfig.tagline,
  initialSearch = "",
  initialCategoryId = "ALL",
}: StorefrontCatalogProps) {
  const cart = useStorefrontCart();
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategoryId, setSelectedCategoryId] =
    useState<string>(initialCategoryId);
  const [selectedBrandId, setSelectedBrandId] = useState<string>("ALL");
  const [selectedSizeFilter, setSelectedSizeFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, string>
  >({});
  const [liveStockMap, setLiveStockMap] = useState<
    Record<string, { availableStock: number; inStock: boolean }>
  >({});
  const [addingVariantId, setAddingVariantId] = useState<string | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const inStockProducts = useMemo(
    () => products.filter((product) => getProductTotalStock(product) > 0),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = inStockProducts.filter((product) => {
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
        const hasSize = (product.variants ?? []).some(
          (v) => getVariantSize(v).toUpperCase() === selectedSizeFilter
        );
        if (!hasSize) return false;
      }
      if (!q) return true;
      const catName =
        typeof product.category === "object" && product.category
          ? product.category.name.toLowerCase()
          : typeof product.category === "string"
            ? product.category.toLowerCase()
            : "";
      const brandLabel =
        typeof product.brand === "object" && product.brand
          ? product.brand.name.toLowerCase()
          : typeof product.brand === "string"
            ? product.brand.toLowerCase()
            : "";
      return (
        product.name.toLowerCase().includes(q) ||
        catName.includes(q) ||
        brandLabel.includes(q) ||
        (product.variants ?? []).some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            (v.barcode?.toLowerCase().includes(q) ?? false)
        )
      );
    });

    const getMinPrice = (p: IProduct) => {
      const prices = (p.variants ?? []).map((v) => getVariantPricing(v).unitPrice);
      return prices.length > 0 ? Math.min(...prices) : 0;
    };

    return [...list].sort((a, b) => {
      if (sortBy === "price-asc") return getMinPrice(a) - getMinPrice(b);
      if (sortBy === "price-desc") return getMinPrice(b) - getMinPrice(a);
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [
    inStockProducts,
    search,
    selectedCategoryId,
    selectedBrandId,
    selectedSizeFilter,
    sortBy,
  ]);

  const handleSelectSize = async (
    productId: string,
    variant: IProductVariant
  ) => {
    const variantId = variant.id ?? variant.sku;
    setSelectedVariants((prev) => ({ ...prev, [productId]: variantId }));
    try {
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
    } catch {
      // Keep initial onlineAvailableStock from catalog payload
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
      let maxStock = getVariantAvailableStock(variant);
      try {
        const availRes = await getOnlineAvailabilityAction(variantId);
        if (availRes.success && availRes.data) {
          maxStock = availRes.data.availableStock;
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
              text: `"${product.name}" (${getVariantSize(variant) || "Selected size"}) is out of stock online.`,
            });
            return;
          }
        }
      } catch {
        if (maxStock <= 0) {
          setToast({
            type: "err",
            text: `"${product.name}" is currently out of stock.`,
          });
          return;
        }
      }

      const { unitPrice } = getVariantPricing(variant);
      const label = getVariantLabel(variant);

      addItemToStorefrontCart(cart, {
        variantId,
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        sku: variant.sku,
        variantLabel: label,
        unitPrice,
        quantity: 1,
        maxStock,
        thumbnailUrl: product.thumbnailUrl || product.imageUrl,
      });

      setIsCartOpen(true);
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
    <StorefrontShell
      brandName={brandName}
      tagline={tagline}
      categories={categories}
      searchValue={search}
      onSearchChange={setSearch}
      selectedCategoryId={selectedCategoryId}
      onSelectCategory={setSelectedCategoryId}
      isCartOpen={isCartOpen}
      onCartOpenChange={setIsCartOpen}
    >
      {/* Hero Showcase Banner */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 text-white dark:border-slate-800">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sky-300 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5" />
              New Season Showroom Collection
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              Authentic Fashion, Delivered Nationwide.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Shop live showroom inventory from {brandName}. Every size &amp;
              color is synced in real time—order with Cash on Delivery or bKash
              across Bangladesh.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="#catalog-grid"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 py-3 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
              >
                Shop Collection
              </a>
              <Link
                href="/track-order"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20"
              >
                <Truck className="h-4 w-4" />
                Track Order
              </Link>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
              <div>
                <p className="text-xs font-bold">Fast Nationwide Delivery</p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  Inside Dhaka ৳70 (24–48h) &bull; Outside Dhaka ৳130 (2–4 days)
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="text-xs font-bold">Authentic Showroom Quality</p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  100% original garments straight from our retail showrooms.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <BadgePercent className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <p className="text-xs font-bold">Cash on Delivery &amp; bKash</p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  Pay comfortably at your doorstep or via mobile wallet.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Sort Bar */}
      <section
        id="catalog-grid"
        className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6 lg:px-8">
          {/* Mobile Search */}
          <div className="relative md:hidden">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search garments, brands, SKUs..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-4 pl-9 text-sm focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("ALL")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategoryId === "ALL"
                  ? "bg-[var(--color-primary)] text-white shadow-xs"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              All ({inStockProducts.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategoryId === cat.id
                    ? "bg-[var(--color-primary)] text-white shadow-xs"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Size Pills + Brand + Sort */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {sz === "ALL" ? "All Sizes" : sz}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {brands.length > 1 && (
                <select
                  value={selectedBrandId}
                  onChange={(e) => setSelectedBrandId(e.target.value)}
                  aria-label="Filter by brand"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="ALL">All Brands</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
                <ArrowDownUp className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort products"
                  className="bg-transparent text-xs font-medium focus:outline-none"
                >
                  <option value="newest">Newest</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>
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
        <div className="mb-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Showing <strong className="text-slate-900 dark:text-white">{filteredProducts.length}</strong>{" "}
            {filteredProducts.length === 1 ? "item" : "items"}
          </span>
          {(selectedCategoryId !== "ALL" ||
            selectedSizeFilter !== "ALL" ||
            search.trim() !== "") && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId("ALL");
                setSelectedBrandId("ALL");
                setSelectedSizeFilter("ALL");
                setSearch("");
              }}
              className="font-semibold text-[var(--color-primary)] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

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
              const totalStock = getProductTotalStock(product);
              const isProductInStock = totalStock > 0;
              const isProductOutOfStock = !isProductInStock;

              const selectedVarId = selectedVariants[product.id];
              const activeVariant =
                variants.find((v) => (v.id ?? v.sku) === selectedVarId) ??
                variants.find((v) => getVariantAvailableStock(v) > 0) ??
                variants[0];
              const activeVarKey = activeVariant
                ? activeVariant.id ?? activeVariant.sku
                : "";
              const liveAvail = activeVarKey
                ? liveStockMap[activeVarKey]
                : undefined;
              const activeStock =
                liveAvail?.availableStock ??
                getVariantAvailableStock(activeVariant);
              const isActiveVariantInStock = activeStock > 0;

              const { sellingPrice, hasDiscount, unitPrice, savings } =
                getVariantPricing(activeVariant);
              const thumb = product.thumbnailUrl || product.imageUrl;
              const catName =
                typeof product.category === "object" && product.category
                  ? product.category.name
                  : typeof product.category === "string"
                    ? product.category
                    : "Apparel";
              const colorAttr = activeVariant
                ? getVariantColor(activeVariant)
                : "";
              const detailHref = `/shop/${encodeURIComponent(
                product.slug || product.id
              )}`;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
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
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                          isProductOutOfStock ? "opacity-60 grayscale-[30%]" : ""
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                        <Package className="h-10 w-10" />
                      </div>
                    )}

                    {isProductOutOfStock && (
                      <span className="absolute top-2.5 right-2.5 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                        Out of Stock
                      </span>
                    )}

                    {!isProductOutOfStock && hasDiscount && savings > 0 && (
                      <span className="absolute top-2.5 right-2.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        Save {formatBdt(savings)}
                      </span>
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
                      {!isProductOutOfStock && activeStock > 0 && activeStock <= 3 && (
                        <span className="font-semibold text-amber-600">
                          Only {activeStock} left!
                        </span>
                      )}
                    </div>

                    <Link
                      href={detailHref}
                      className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 hover:text-[var(--color-primary)] dark:text-slate-100"
                    >
                      {product.name}
                    </Link>

                    {/* Available Size Pills */}
                    {variants.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {variants.map((v) => {
                          const vKey = v.id ?? v.sku;
                          const isSelected = vKey === activeVarKey;
                          const vStock =
                            liveStockMap[vKey]?.availableStock ??
                            getVariantAvailableStock(v);
                          const isVariantInStock = vStock > 0;
                          const sizeLabel =
                            getVariantSize(v) || v.name || "STD";
                          return (
                            <button
                              key={vKey}
                              type="button"
                              onClick={() => handleSelectSize(product.id, v)}
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                isSelected
                                  ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                                  : !isVariantInStock
                                    ? "border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-800/60"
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
                          {formatBdt(unitPrice)}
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
                          disabled={
                            addingVariantId === activeVarKey ||
                            !isProductInStock ||
                            !isActiveVariantInStock
                          }
                          onClick={() =>
                            handleAddToCart(product, activeVariant)
                          }
                          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          {!isProductInStock || !isActiveVariantInStock
                            ? "Out of Stock"
                            : addingVariantId === activeVarKey
                              ? "Adding..."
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
    </StorefrontShell>
  );
}

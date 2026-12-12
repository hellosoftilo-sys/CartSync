"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Package,
  Search,
  ShoppingBag,
  Store,
  Tag,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import type { IStorefrontProduct } from "../../../../services/custom/channel.service";

export interface StorefrontCatalogProps {
  products: IStorefrontProduct[];
  enablePosTerminal: boolean;
}

const formatPrice = (amount: number | null | undefined) => {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(amount);
};

export function StorefrontCatalog({
  products,
  enablePosTerminal,
}: StorefrontCatalogProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return ["ALL", ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((product) => {
      if (
        selectedCategory !== "ALL" &&
        product.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        (product.brand?.toLowerCase().includes(q) ?? false) ||
        (product.category?.toLowerCase().includes(q) ?? false) ||
        (product.variants?.some(
          (v) =>
            (v.sku?.toLowerCase().includes(q) ?? false) ||
            (v.barcode?.toLowerCase().includes(q) ?? false)
        ) ??
          false)
      );
    });
  }, [products, search, selectedCategory]);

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

          <div className="flex items-center gap-3">
            {enablePosTerminal && (
              <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 sm:inline-flex dark:bg-emerald-950/50 dark:text-emerald-300">
                <Store className="h-3.5 w-3.5" />
                In-Store POS Active
              </span>
            )}
            <Link
              href="/signin"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90 sm:text-sm"
            >
              <span>Staff / POS Login</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[var(--color-primary)] dark:bg-blue-950/50">
              <Tag className="h-3.5 w-3.5" />
              {siteConfig.tagline}
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Live Online Storefront
            </h1>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Browse real-time inventory synced across all {siteConfig.appName}{" "}
              stores and fulfillment warehouses.
            </p>
          </div>

          {/* Search & Category Filters */}
          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products, brands, SKUs..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-4 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      selectedCategory === cat
                        ? "bg-[var(--color-primary)] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {cat === "ALL" ? "All Categories" : cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <Package className="h-10 w-10 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
              No storefront products found
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
              {products.length === 0
                ? "Products marked as Online Visible with fulfillment stock will appear here automatically."
                : "Try adjusting your search query or category filter."}
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const firstVariant = product.variants?.[0];
              const sellingPrice =
                firstVariant?.sellingPrice ?? product.sellingPrice ?? 0;
              const discountPrice =
                firstVariant?.discountPrice ?? product.discountPrice;
              const hasDiscount =
                typeof discountPrice === "number" &&
                discountPrice > 0 &&
                discountPrice < sellingPrice;
              const stockCount =
                product.totalStock ??
                product.variants?.reduce(
                  (sum, v) => sum + (v.availableStock ?? 0),
                  0
                ) ??
                0;

              return (
                <article
                  key={product.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                        <Package className="h-10 w-10" />
                      </div>
                    )}
                    <span
                      className={`absolute top-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-xs ${
                        stockCount > 0
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-800/80 text-white"
                      }`}
                    >
                      {stockCount > 0 ? `${stockCount} in stock` : "Out of stock"}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        {product.category || "General"}
                      </span>
                      {product.brand && (
                        <span className="truncate">{product.brand}</span>
                      )}
                    </div>

                    <h2 className="mt-1 line-clamp-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {product.name}
                    </h2>

                    {product.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {product.description}
                      </p>
                    )}

                    <div className="mt-auto flex items-baseline justify-between pt-4">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {formatPrice(hasDiscount ? discountPrice : sellingPrice)}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatPrice(sellingPrice)}
                          </span>
                        )}
                      </div>
                      {product.variants && product.variants.length > 0 && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {product.variants.length} variant
                          {product.variants.length > 1 ? "s" : ""}
                        </span>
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

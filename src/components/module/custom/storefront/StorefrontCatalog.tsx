"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownUp,
  ArrowRight,
  Check,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import { useToast } from "../../../shared/ToastProvider";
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
import { StorefrontImage } from "./StorefrontImage";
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
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, string>
  >({});
  const [liveStockMap, setLiveStockMap] = useState<
    Record<string, { availableStock: number; inStock: boolean }>
  >({});
  const [addingVariantId, setAddingVariantId] = useState<string | null>(null);
  const [quickAddProduct, setQuickAddProduct] = useState<IProduct | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const toast = useToast();

  const inStockProducts = useMemo(
    () => products.filter((product) => getProductTotalStock(product) > 0),
    [products]
  );

  const heroImageUrl = useMemo(() => {
    const firstWithImage = inStockProducts.find(
      (p) => (p.thumbnailUrl || p.imageUrl)?.trim()
    );
    return firstWithImage?.thumbnailUrl || firstWithImage?.imageUrl || null;
  }, [inStockProducts]);

  const lookbookImageUrl = useMemo(() => {
    const secondWithImage = inStockProducts.filter((p) =>
      (p.thumbnailUrl || p.imageUrl)?.trim()
    )[1];
    return (
      secondWithImage?.thumbnailUrl ||
      secondWithImage?.imageUrl ||
      heroImageUrl
    );
  }, [inStockProducts, heroImageUrl]);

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
    sortBy,
  ]);

  const handleAddToCart = async (
    product: IProduct,
    variant: IProductVariant
  ) => {
    const variantId = variant.id ?? variant.sku;
    setAddingVariantId(variantId);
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
            toast.error(
              `"${product.name}" (${getVariantSize(variant) || "Selected size"}) is out of stock online.`
            );
            return;
          }
        }
      } catch {
        if (maxStock <= 0) {
          toast.error(`"${product.name}" is currently out of stock.`);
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

      setQuickAddProduct(null);
      setIsCartOpen(true);
      toast.success(
        `Added "${product.name}"${label ? ` (${label})` : ""} to bag.`
      );
    } finally {
      setAddingVariantId(null);
    }
  };

  const handleQuickAddClick = (
    product: IProduct,
    activeVariant: IProductVariant
  ) => {
    const variants = product.variants ?? [];
    if (variants.length > 1) {
      setQuickAddProduct(product);
      return;
    }
    void handleAddToCart(product, activeVariant);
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
      {/* 1. Editorial Hero Banner (aligned to max-w-7xl grid edges at every zoom level) */}
      <section className="relative w-full overflow-hidden bg-[#0B0B0C]">
        <div className="relative mx-auto flex min-h-[480px] w-full max-w-7xl items-center px-4 py-14 sm:px-6 lg:min-h-[540px] lg:px-8 lg:py-20">
          {/* Right-aligned editorial model portrait aligned with max-w-7xl right edge */}
          <div
            className="pointer-events-none absolute inset-y-0 right-0 h-full w-full sm:right-6 lg:right-8 lg:w-[62%]"
            style={{
              maskImage:
                "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.5) 22%, black 48%, black 88%, transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.5) 22%, black 48%, black 88%, transparent 100%)",
            }}
          >
            <StorefrontImage
              src="/images/hero-editorial.jpg"
              alt={`${brandName} seasonal showcase`}
              loading="eager"
              className="h-full w-full object-cover object-top"
              placeholderClassName="hidden"
            />
          </div>

          {/* Smooth Multi-Stop Directional Gradients melting image into #0B0B0C */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0B0C] from-25% via-[#0B0B0C]/75 via-50% to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0C] via-transparent to-[#0B0B0C]/35" />

          <div className="relative z-10 max-w-xl">
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.28em] text-[#C8A97E]">
              NEW SEASON COLLECTION
            </p>
            <h1 className="max-w-xl font-serif text-5xl font-normal leading-[1.03] tracking-tight text-[#F5F3EF] sm:text-6xl lg:text-[72px]">
              Style that
              <br />
              <span className="italic text-[#C8A97E]">speaks.</span>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-[#9A958E] sm:text-base">
              Authentic showroom craftsmanship curated from {brandName}, with
              live size availability and nationwide Cash on Delivery.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-5">
              <a
                href="#catalog-grid"
                className="inline-flex items-center gap-2 rounded-full bg-[#C8A97E] px-7 py-3.5 text-sm font-medium text-[#0B0B0C] transition-colors hover:bg-[#D6BA92]"
              >
                Shop Your Style
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/track-order"
                className="text-sm text-[#F5F3EF]/80 underline-offset-4 transition-colors hover:text-[#C8A97E] hover:underline"
              >
                Track Your Order
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Sticky Centered Floating Category Pill Bar */}
      <div className="sticky top-[72px] z-20 -mt-7 flex justify-center px-4">
        <div className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/10 bg-[#141416]/95 p-1.5 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("ALL")}
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium tracking-wide transition-colors ${
              selectedCategoryId === "ALL"
                ? "bg-[#C8A97E] font-semibold text-[#0B0B0C]"
                : "text-[#9A958E] hover:text-[#F5F3EF]"
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-medium tracking-wide transition-colors ${
                selectedCategoryId === cat.id
                  ? "bg-[#C8A97E] font-semibold text-[#0B0B0C]"
                  : "text-[#9A958E] hover:text-[#F5F3EF]"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Catalog Section ("The Edit") */}
      <main
        id="catalog-grid"
        className={`mx-auto w-full max-w-7xl px-4 pt-8 pb-16 sm:px-6 lg:px-8 ${
          cart.length > 0 ? "pb-24 md:pb-16" : ""
        }`}
      >
        {/* Section Header: Serif Title + Compact Size & Sort Controls */}
        <div className="mb-8 flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A97E]">
              THE EDIT
            </p>
            <h2 className="mt-1 font-serif text-3xl font-normal tracking-tight text-[#F5F3EF] sm:text-4xl">
              The Collection
            </h2>
            <p className="mt-1 text-xs text-[#9A958E]">
              Showing{" "}
              <span className="font-semibold tabular-nums text-[#F5F3EF]">
                {filteredProducts.length}
              </span>{" "}
              {filteredProducts.length === 1 ? "piece" : "pieces"} in showroom
              stock
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {brands.length > 1 && (
              <select
                value={selectedBrandId}
                onChange={(e) => setSelectedBrandId(e.target.value)}
                aria-label="Filter by brand"
                className="rounded-full border border-white/10 bg-[#141416] px-3.5 py-1.5 text-xs font-medium text-[#F5F3EF] focus:border-[#C8A97E] focus:outline-none"
              >
                <option value="ALL">All Labels</option>
                {brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            )}

            {/* Sort Selector */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#141416] px-3.5 py-1.5">
              <ArrowDownUp className="h-3.5 w-3.5 text-[#C8A97E]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort products"
                className="bg-transparent text-xs font-medium text-[#F5F3EF] focus:outline-none"
              >
                <option value="newest" className="bg-[#141416] text-[#F5F3EF]">
                  View all / Newest
                </option>
                <option
                  value="price-asc"
                  className="bg-[#141416] text-[#F5F3EF]"
                >
                  Price: Low to High
                </option>
                <option
                  value="price-desc"
                  className="bg-[#141416] text-[#F5F3EF]"
                >
                  Price: High to Low
                </option>
              </select>
            </div>

            {(selectedCategoryId !== "ALL" ||
              selectedBrandId !== "ALL" ||
              search.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId("ALL");
                  setSelectedBrandId("ALL");
                  setSearch("");
                }}
                className="text-xs font-medium text-[#C8A97E] underline-offset-4 hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Product Grid: Strictly 2 columns on mobile, 4 columns on desktop */}
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#141416] px-6 py-20 text-center">
            <Package className="h-10 w-10 text-[#9A958E]/50" />
            <h3 className="mt-4 font-serif text-xl text-[#F5F3EF]">
              No pieces match your selection
            </h3>
            <p className="mt-1.5 max-w-md text-xs text-[#9A958E]">
              Adjust your size, category, or search filter to explore the full
              collection.
            </p>
            {(selectedCategoryId !== "ALL" ||
              selectedBrandId !== "ALL" ||
              search.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId("ALL");
                  setSelectedBrandId("ALL");
                  setSearch("");
                }}
                className="mt-5 rounded-full bg-[#C8A97E] px-6 py-2.5 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92]"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {filteredProducts.map((product) => {
              const variants = product.variants ?? [];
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
              const detailHref = `/shop/${encodeURIComponent(
                product.slug || product.id
              )}`;

              return (
                <article key={product.id} className="group flex flex-col">
                  {/* aspect-[4/5] Dark Studio Image Frame */}
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-[#161618] after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-t after:from-black/30 after:via-transparent after:to-transparent">
                    <Link href={detailHref} className="block h-full w-full">
                      <StorefrontImage
                        src={thumb}
                        alt={product.name}
                        iconClassName="h-10 w-10 sm:h-12 sm:w-12"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </Link>

                    {/* Top-left minimal badge */}
                    {hasDiscount && savings > 0 ? (
                      <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-[#F5F3EF] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#0B0B0C]">
                        SAVE {formatBdt(savings)}
                      </span>
                    ) : (
                      <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-[#F5F3EF] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#0B0B0C]">
                        NEW
                      </span>
                    )}

                    {/* Hover / Mobile Quick-Action Overlay Pill */}
                    {activeVariant && (
                      <div className="absolute inset-x-2.5 bottom-2.5 z-10 flex justify-center opacity-100 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100">
                        <button
                          type="button"
                          disabled={
                            addingVariantId === activeVarKey ||
                            (variants.length <= 1 && !isActiveVariantInStock)
                          }
                          onClick={() =>
                            handleQuickAddClick(product, activeVariant)
                          }
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#0B0B0C]/90 px-3 py-2 text-[11px] font-semibold tracking-wide text-[#F5F3EF] backdrop-blur-md transition-colors hover:border-[#C8A97E] hover:bg-[#C8A97E] hover:text-[#0B0B0C] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          {addingVariantId === activeVarKey
                            ? "Adding..."
                            : variants.length > 1
                              ? "Quick Add / Size"
                              : "Quick Add"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Card Details Below Image */}
                  <div className="mt-3 flex flex-col">
                    <Link
                      href={detailHref}
                      className="line-clamp-1 text-sm font-medium text-[#F5F3EF] transition-colors hover:text-[#C8A97E] sm:text-base"
                    >
                      {product.name}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[#9A958E]">
                      {catName}
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                      <span className="text-sm font-semibold text-[#C8A97E] sm:text-base">
                        {formatBdt(unitPrice)}
                      </span>
                      {hasDiscount && (
                        <span className="text-xs text-[#9A958E] line-through">
                          {formatBdt(sellingPrice)}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* 4. Editorial Lookbook Split Section */}
        <section
          id="lookbook"
          className="mt-20 grid grid-cols-1 items-center gap-8 border-t border-white/10 py-16 lg:grid-cols-12 lg:gap-12"
        >
          <div className="lg:col-span-5">
            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/10 bg-[#141416]">
              <StorefrontImage
                src={lookbookImageUrl}
                alt={`${brandName} Showroom Lookbook`}
                iconClassName="h-14 w-14"
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0B0C]/70 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C8A97E]">
                  SHOWROOM EDITION
                </p>
                <p className="mt-1 font-serif text-lg text-[#F5F3EF]">
                  Curated silhouettes, tailored for presence.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[#C8A97E]">
              THE SHOWROOM STANDARD
            </p>
            <h2 className="mt-3 font-serif text-3xl font-normal leading-[1.12] text-[#F5F3EF] sm:text-4xl md:text-5xl">
              Crafted for presence,{" "}
              <span className="italic text-[#C8A97E]">built to last.</span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#9A958E] sm:text-base">
              Every piece at {brandName} is inspected in our showroom before it
              reaches your wardrobe. Real-time inventory ensures the size you
              choose online is reserved directly from our shelves for rapid
              dispatch.
            </p>

            <div className="mt-8">
              <a
                href="#catalog-grid"
                className="inline-flex items-center gap-2 rounded-full bg-[#C8A97E] px-6 py-3 text-sm font-medium text-[#0B0B0C] transition-colors hover:bg-[#D6BA92]"
              >
                Explore Collection
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <div className="mt-12 grid gap-4 border-t border-white/10 pt-8 sm:grid-cols-3">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C8A97E]" />
                <div>
                  <p className="text-xs font-semibold text-[#F5F3EF]">
                    Authentic Showroom Stock
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9A958E]">
                    Live-verified garments directly from our shelves.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#C8A97E]" />
                <div>
                  <p className="text-xs font-semibold text-[#F5F3EF]">
                    Nationwide Cash on Delivery
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9A958E]">
                    Pay at your doorstep anywhere in Bangladesh.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-[#C8A97E]" />
                <div>
                  <p className="text-xs font-semibold text-[#F5F3EF]">
                    7-Day Easy Size Exchange
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9A958E]">
                    Effortless size swaps if the fit isn&apos;t exact.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quick Size-Picker Drawer / Modal for Multi-Size Products */}
      {quickAddProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setQuickAddProduct(null)}
        >
          <div
            role="dialog"
            aria-label={`Select size for ${quickAddProduct.name}`}
            className="w-full max-w-md rounded-t-2xl border border-white/10 bg-[#141416] p-6 text-[#F5F3EF] shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#161618]">
                <StorefrontImage
                  src={quickAddProduct.thumbnailUrl || quickAddProduct.imageUrl}
                  alt={quickAddProduct.name}
                  iconClassName="h-6 w-6"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A97E]">
                  Select Size to Add
                </p>
                <h3 className="mt-0.5 line-clamp-2 font-serif text-lg font-medium text-[#F5F3EF]">
                  {quickAddProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddProduct(null)}
                aria-label="Close size picker"
                className="rounded-full p-1.5 text-[#9A958E] hover:bg-white/5 hover:text-[#F5F3EF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {(quickAddProduct.variants ?? []).map((v) => {
                const vKey = v.id ?? v.sku;
                const vStock =
                  liveStockMap[vKey]?.availableStock ??
                  getVariantAvailableStock(v);
                const inStock = vStock > 0;
                const { unitPrice: vPrice } = getVariantPricing(v);
                const sizeLabel = getVariantSize(v) || v.name || "STD";
                const colorLabel = getVariantColor(v);
                const isSelected = selectedVariants[quickAddProduct.id] === vKey;
                const isAddingThis = addingVariantId === vKey;

                return (
                  <button
                    key={vKey}
                    type="button"
                    disabled={!inStock || isAddingThis}
                    onClick={() => {
                      setSelectedVariants((prev) => ({
                        ...prev,
                        [quickAddProduct.id]: vKey,
                      }));
                      void handleAddToCart(quickAddProduct, v);
                    }}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                      !inStock
                        ? "cursor-not-allowed border-white/5 bg-[#0B0B0C]/50 opacity-40"
                        : isSelected
                          ? "border-[#C8A97E] bg-[#C8A97E]/10 ring-1 ring-[#C8A97E]"
                          : "border-white/10 bg-[#0B0B0C] hover:border-[#C8A97E]/60"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#F5F3EF]">
                        {sizeLabel}
                      </span>
                      {isSelected && inStock && (
                        <Check className="h-3.5 w-3.5 text-[#C8A97E]" />
                      )}
                    </div>
                    {colorLabel && (
                      <span className="truncate text-[10px] text-[#9A958E]">
                        {colorLabel}
                      </span>
                    )}
                    <div className="mt-1.5 flex w-full items-center justify-between text-[11px] tabular-nums">
                      <span className="font-semibold text-[#C8A97E]">
                        {formatBdt(vPrice)}
                      </span>
                      <span className="text-[10px] text-[#9A958E]">
                        {!inStock
                          ? "Sold out"
                          : isAddingThis
                            ? "..."
                            : `${vStock} left`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </StorefrontShell>
  );
}

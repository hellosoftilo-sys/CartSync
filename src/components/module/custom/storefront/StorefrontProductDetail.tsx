"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import type {
  ICategory,
  IProduct,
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

export interface StorefrontProductDetailProps {
  product: IProduct;
  relatedProducts?: IProduct[];
  categories?: ICategory[];
  brandName?: string;
  tagline?: string;
}

export function StorefrontProductDetail({
  product,
  relatedProducts = [],
  categories = [],
  brandName,
  tagline,
}: StorefrontProductDetailProps) {
  const router = useRouter();
  const cart = useStorefrontCart();
  const variants = useMemo(() => product.variants ?? [], [product.variants]);

  const images = useMemo(() => {
    const raw = [
      product.thumbnailUrl,
      product.imageUrl,
      ...(product.galleryUrls ?? []),
    ].filter((u): u is string => Boolean(u && u.trim()));
    return Array.from(new Set(raw));
  }, [product]);

  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const uniqueColors = useMemo(() => {
    const set = new Set<string>();
    variants.forEach((v) => {
      const c = getVariantColor(v);
      if (c) set.add(c);
    });
    return Array.from(set);
  }, [variants]);

  const initialVariant = useMemo(
    () => variants.find((v) => getVariantAvailableStock(v) > 0) ?? variants[0],
    [variants]
  );

  const [selectedColor, setSelectedColor] = useState<string>(() =>
    initialVariant ? getVariantColor(initialVariant) : ""
  );
  const [selectedVarKey, setSelectedVarKey] = useState<string>(
    () => initialVariant?.id ?? initialVariant?.sku ?? ""
  );
  const [quantity, setQuantity] = useState(1);
  const [availability, setAvailability] = useState<{
    availableStock: number;
    inStock: boolean;
  } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const visibleVariants = useMemo(() => {
    if (uniqueColors.length <= 1 || !selectedColor) return variants;
    const byColor = variants.filter(
      (v) => getVariantColor(v) === selectedColor
    );
    return byColor.length > 0 ? byColor : variants;
  }, [variants, uniqueColors.length, selectedColor]);

  const activeVariant =
    variants.find((v) => (v.id ?? v.sku) === selectedVarKey) ??
    visibleVariants[0] ??
    variants[0];

  useEffect(() => {
    if (!selectedVarKey) return;
    let cancelled = false;
    const load = async () => {
      setIsChecking(true);
      try {
        const res = await getOnlineAvailabilityAction(selectedVarKey);
        if (!cancelled && res.success && res.data) {
          setAvailability({
            availableStock: res.data.availableStock,
            inStock: res.data.inStock,
          });
        }
      } catch {
        // Fallback to variant stock from catalog
      } finally {
        if (!cancelled) setIsChecking(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedVarKey]);

  const productTotalStock = getProductTotalStock(product);
  const liveStock =
    availability?.availableStock ?? getVariantAvailableStock(activeVariant);
  const isInStock = productTotalStock > 0 && liveStock > 0;
  const isOutOfStock = !isInStock;

  const { sellingPrice, hasDiscount, unitPrice, savings } =
    getVariantPricing(activeVariant);
  const catName =
    typeof product.category === "object" && product.category
      ? product.category.name
      : typeof product.category === "string"
        ? product.category
        : "Apparel";
  const brandLabel =
    typeof product.brand === "object" && product.brand
      ? product.brand.name
      : typeof product.brand === "string"
        ? product.brand
        : "";

  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    const matching = variants.filter((v) => getVariantColor(v) === color);
    const next =
      matching.find((v) => getVariantAvailableStock(v) > 0) ?? matching[0];
    if (next) {
      setSelectedVarKey(next.id ?? next.sku);
      setQuantity(1);
    }
  };

  const handleAdd = (goToCheckout: boolean) => {
    if (!activeVariant || isOutOfStock) return;
    const variantId = activeVariant.id ?? activeVariant.sku;
    const label = getVariantLabel(activeVariant);
    const qtyToAdd = Math.max(1, Math.min(quantity, liveStock));

    addItemToStorefrontCart(cart, {
      variantId,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      sku: activeVariant.sku,
      variantLabel: label,
      unitPrice,
      quantity: qtyToAdd,
      maxStock: liveStock,
      thumbnailUrl: product.thumbnailUrl || product.imageUrl,
    });

    if (goToCheckout) {
      router.push("/shop/checkout");
    } else {
      setIsCartOpen(true);
      setAddedFeedback(true);
      setTimeout(() => setAddedFeedback(false), 2200);
    }
  };

  const activeImage = images[activeImageIndex] ?? images[0];

  return (
    <StorefrontShell
      brandName={brandName}
      tagline={tagline}
      categories={categories}
      isCartOpen={isCartOpen}
      onCartOpenChange={setIsCartOpen}
    >
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center gap-2 text-xs text-slate-500">
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[var(--color-primary)] dark:text-slate-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Shop
          </Link>
          <span>/</span>
          <span>{catName}</span>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Image Gallery */}
          <div className="space-y-3 lg:col-span-6">
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              {activeImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeImage}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-400">
                  <Package className="h-16 w-16" />
                </div>
              )}
              {hasDiscount && savings > 0 && (
                <span className="absolute top-3 left-3 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white shadow-xs">
                  Save {formatBdt(savings)}
                </span>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {images.map((imgUrl, idx) => (
                  <button
                    key={imgUrl}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                      idx === activeImageIndex
                        ? "border-[var(--color-primary)] shadow-xs"
                        : "border-slate-200 opacity-70 hover:opacity-100 dark:border-slate-800"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt={`${product.name} view ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Details & Selectors */}
          <div className="flex flex-col space-y-5 lg:col-span-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                <span>{brandLabel || catName}</span>
                {activeVariant?.sku && (
                  <span className="font-mono text-[11px] text-slate-400">
                    &bull; SKU: {activeVariant.sku}
                  </span>
                )}
              </div>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                {product.name}
              </h1>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
                {formatBdt(unitPrice)}
              </span>
              {hasDiscount && (
                <span className="text-base text-slate-400 line-through">
                  {formatBdt(sellingPrice)}
                </span>
              )}
            </div>

            {product.description && (
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {product.description}
              </p>
            )}

            {/* Color Selector Pills */}
            {uniqueColors.length > 0 && (
              <div>
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Color:{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {selectedColor || getVariantColor(activeVariant)}
                  </strong>
                </span>
                <div className="flex flex-wrap gap-2">
                  {uniqueColors.map((color) => {
                    const isSelected = color === selectedColor;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => handleSelectColor(color)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          isSelected
                            ? "border-[var(--color-primary)] bg-blue-50 text-[var(--color-primary)] dark:bg-blue-950/50"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selector Pills */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Select Size
                </span>
                {isChecking ? (
                  <span className="text-xs text-slate-400">
                    Checking live stock...
                  </span>
                ) : isOutOfStock ? (
                  <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-600 dark:bg-red-950/50 dark:text-red-400">
                    Out of Stock
                  </span>
                ) : liveStock <= 3 ? (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                    Only {liveStock} left!
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-emerald-600">
                    In Stock ({liveStock} available)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {visibleVariants.map((v) => {
                  const vKey = v.id ?? v.sku;
                  const isSelected = vKey === (activeVariant?.id ?? activeVariant?.sku);
                  const vStock = getVariantAvailableStock(v);
                  const disabled = !(vStock > 0);
                  const sizeLabel = getVariantSize(v) || v.name || "STD";
                  return (
                    <button
                      key={vKey}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedVarKey(vKey);
                        setQuantity(1);
                      }}
                      className={`min-w-[54px] rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors ${
                        disabled
                          ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-800/50"
                          : isSelected
                            ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      {sizeLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Stepper */}
            {!isOutOfStock && (
              <div className="flex items-center gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Quantity
                </span>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-bold">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= liveStock}
                    onClick={() =>
                      setQuantity((q) => Math.min(liveStock, q + 1))
                    }
                    className="p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {addedFeedback && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Added to your shopping bag!
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button
                type="button"
                disabled={!activeVariant || isOutOfStock}
                onClick={() => handleAdd(false)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <ShoppingCart className="h-4 w-4" />
                Add to Bag
              </button>
              <button
                type="button"
                disabled={!activeVariant || isOutOfStock}
                onClick={() => handleAdd(true)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 py-3.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Order Now (COD)
              </button>
            </div>

            {/* Trust Badges */}
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                <span>Inside Dhaka ৳70 &bull; Outside ৳130</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Cash on Delivery &amp; Easy Exchange</span>
              </div>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-14 border-t border-slate-200 pt-10 dark:border-slate-800">
            <h2 className="text-lg font-bold tracking-tight">
              You May Also Like
            </h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {relatedProducts.map((rel) => {
                const relThumb = rel.thumbnailUrl || rel.imageUrl;
                const relVar = rel.variants?.[0];
                const { unitPrice: relPrice, hasDiscount: relDisc, sellingPrice: relOrig } =
                  getVariantPricing(relVar);
                const relOut = !(getProductTotalStock(rel) > 0);
                return (
                  <Link
                    key={rel.id}
                    href={`/shop/${encodeURIComponent(rel.slug || rel.id)}`}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      {relThumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={relThumb}
                          alt={rel.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-400">
                          <Package className="h-8 w-8" />
                        </div>
                      )}
                      {relOut && (
                        <span className="absolute top-2 right-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
                          Out of Stock
                        </span>
                      )}
                    </div>
                    <div className="p-3.5">
                      <p className="line-clamp-1 text-sm font-semibold text-slate-900 group-hover:text-[var(--color-primary)] dark:text-white">
                        {rel.name}
                      </p>
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <span className="text-sm font-bold">
                          {formatBdt(relPrice)}
                        </span>
                        {relDisc && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatBdt(relOrig)}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </StorefrontShell>
  );
}

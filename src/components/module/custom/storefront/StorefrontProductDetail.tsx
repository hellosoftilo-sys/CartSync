"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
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
import { StorefrontImage } from "./StorefrontImage";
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
      hideMobileCartBar
    >
      <main className="mx-auto max-w-6xl px-4 py-10 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="mb-8 flex items-center gap-2 text-xs text-[#9A958E]">
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 font-medium text-[#F5F3EF] transition-colors hover:text-[#C8A97E]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Collection
          </Link>
          <span>/</span>
          <span className="uppercase tracking-wider">{catName}</span>
        </div>

        <div className="grid gap-10 lg:grid-cols-12">
          {/* Image Gallery */}
          <div className="space-y-3.5 lg:col-span-6">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#161618]">
              <StorefrontImage
                src={activeImage}
                alt={product.name}
                loading="eager"
                iconClassName="h-16 w-16"
              />
              {hasDiscount && savings > 0 && (
                <span className="absolute top-3.5 left-3.5 rounded-full bg-[#F5F3EF] px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#0B0B0C]">
                  SAVE {formatBdt(savings)}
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
                    className={`h-20 w-16 shrink-0 overflow-hidden rounded-lg border transition-all ${
                      idx === activeImageIndex
                        ? "border-[#C8A97E] ring-1 ring-[#C8A97E]"
                        : "border-white/10 opacity-60 hover:opacity-100"
                    }`}
                  >
                    <StorefrontImage
                      src={imgUrl}
                      alt={`${product.name} view ${idx + 1}`}
                      iconClassName="h-6 w-6"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Details & Selectors */}
          <div className="flex flex-col space-y-6 lg:col-span-6">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A97E]">
                <span>{brandLabel || catName}</span>
                {activeVariant?.sku && (
                  <span className="font-mono text-[11px] font-normal text-[#9A958E]">
                    &bull; SKU: {activeVariant.sku}
                  </span>
                )}
              </div>
              <h1 className="mt-2 font-serif text-3xl font-normal leading-tight tracking-tight text-[#F5F3EF] sm:text-4xl">
                {product.name}
              </h1>
            </div>

            <div className="flex items-baseline gap-3 border-b border-white/10 pb-5 tabular-nums">
              <span className="text-2xl font-semibold text-[#C8A97E] sm:text-3xl">
                {formatBdt(unitPrice)}
              </span>
              {hasDiscount && (
                <span className="text-base text-[#9A958E] line-through">
                  {formatBdt(sellingPrice)}
                </span>
              )}
            </div>

            {product.description && (
              <p className="text-sm leading-relaxed text-[#9A958E]">
                {product.description}
              </p>
            )}

            {/* Color Selector Pills */}
            {uniqueColors.length > 0 && (
              <div>
                <span className="mb-2.5 block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9A958E]">
                  Color:{" "}
                  <strong className="font-medium text-[#F5F3EF]">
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
                        className={`rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                          isSelected
                            ? "border-[#C8A97E] bg-[#C8A97E]/15 text-[#C8A97E]"
                            : "border-white/10 bg-[#141416] text-[#F5F3EF] hover:border-white/25"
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
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9A958E]">
                  Select Size
                </span>
                {isChecking ? (
                  <span className="text-xs text-[#9A958E]">
                    Checking live stock...
                  </span>
                ) : isOutOfStock ? (
                  <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
                    Out of Stock
                  </span>
                ) : liveStock <= 3 ? (
                  <span className="rounded-full border border-[#C8A97E]/40 bg-[#C8A97E]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#C8A97E]">
                    Only {liveStock} left
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[#C8A97E]">
                    In Stock ({liveStock} available)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5">
                {visibleVariants.map((v) => {
                  const vKey = v.id ?? v.sku;
                  const isSelected =
                    vKey === (activeVariant?.id ?? activeVariant?.sku);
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
                      className={`min-w-[54px] rounded-full border px-4 py-2.5 text-xs font-semibold transition-colors ${
                        disabled
                          ? "cursor-not-allowed border-white/5 bg-[#141416]/50 text-[#9A958E]/40 line-through"
                          : isSelected
                            ? "border-[#C8A97E] bg-[#C8A97E] text-[#0B0B0C]"
                            : "border-white/10 bg-[#141416] text-[#F5F3EF] hover:border-[#C8A97E]/50"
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
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9A958E]">
                  Quantity
                </span>
                <div className="inline-flex items-center rounded-full border border-white/10 bg-[#141416]">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-[#9A958E] transition-colors hover:text-[#F5F3EF] disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums text-[#F5F3EF]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= liveStock}
                    onClick={() =>
                      setQuantity((q) => Math.min(liveStock, q + 1))
                    }
                    className="p-2.5 text-[#9A958E] transition-colors hover:text-[#F5F3EF] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {addedFeedback && (
              <div className="flex items-center gap-2 rounded-xl border border-[#C8A97E]/30 bg-[#C8A97E]/10 px-4 py-2.5 text-xs font-medium text-[#C8A97E]">
                <CheckCircle2 className="h-4 w-4" />
                Added to your shopping bag.
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button
                type="button"
                disabled={!activeVariant || isOutOfStock}
                onClick={() => handleAdd(false)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-white/15 bg-[#141416] px-6 py-3.5 text-sm font-medium text-[#F5F3EF] transition-colors hover:border-[#C8A97E]/60 hover:text-[#C8A97E] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ShoppingBag className="h-4 w-4" />
                Add to Bag
              </button>
              <button
                type="button"
                disabled={!activeVariant || isOutOfStock}
                onClick={() => handleAdd(true)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#C8A97E] px-6 py-3.5 text-sm font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Order Now (COD)
              </button>
            </div>

            {/* Trust Badges */}
            <div className="grid gap-3 rounded-xl border border-white/[0.08] bg-[#141416] p-4 text-xs text-[#9A958E] sm:grid-cols-2">
              <div className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 shrink-0 text-[#C8A97E]" />
                <span>Inside Dhaka ৳70 &bull; Outside ৳130</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#C8A97E]" />
                <span>Cash on Delivery &amp; Easy Exchange</span>
              </div>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-20 border-t border-white/10 pt-12">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A97E]">
              CURATED FOR YOU
            </p>
            <h2 className="mt-1 font-serif text-2xl font-normal tracking-tight text-[#F5F3EF] sm:text-3xl">
              You May Also Like
            </h2>
            <div className="mt-6 grid grid-cols-2 gap-3.5 sm:gap-6 lg:grid-cols-4">
              {relatedProducts.map((rel) => {
                const relThumb = rel.thumbnailUrl || rel.imageUrl;
                const relVar = rel.variants?.[0];
                const {
                  unitPrice: relPrice,
                  hasDiscount: relDisc,
                  sellingPrice: relOrig,
                } = getVariantPricing(relVar);
                const relOut = !(getProductTotalStock(rel) > 0);
                return (
                  <Link
                    key={rel.id}
                    href={`/shop/${encodeURIComponent(rel.slug || rel.id)}`}
                    className="group flex flex-col"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#161618]">
                      <StorefrontImage
                        src={relThumb}
                        alt={rel.name}
                        iconClassName="h-8 w-8"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      {relOut && (
                        <span className="absolute top-2.5 right-2.5 rounded-full bg-[#0B0B0C]/85 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#F5F3EF]">
                          Out of Stock
                        </span>
                      )}
                    </div>
                    <div className="mt-3">
                      <p className="line-clamp-1 text-sm font-medium text-[#F5F3EF] transition-colors group-hover:text-[#C8A97E]">
                        {rel.name}
                      </p>
                      <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                        <span className="text-sm font-semibold text-[#C8A97E]">
                          {formatBdt(relPrice)}
                        </span>
                        {relDisc && (
                          <span className="text-xs text-[#9A958E] line-through">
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

      {/* Sticky Mobile Order Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#141416]/95 px-4 py-3 backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-[#9A958E]">
              Total ({quantity} {quantity === 1 ? "item" : "items"})
            </p>
            <p className="text-base font-semibold tabular-nums text-[#C8A97E]">
              {formatBdt(unitPrice * quantity)}
            </p>
          </div>
          <button
            type="button"
            disabled={!activeVariant || isOutOfStock}
            onClick={() => handleAdd(true)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#C8A97E] px-5 py-3 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#D6BA92] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isOutOfStock ? "Out of Stock" : "Order Now (COD)"}
          </button>
        </div>
      </div>
    </StorefrontShell>
  );
}

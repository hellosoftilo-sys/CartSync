"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Package,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { formatBdt } from "../../../../lib/formatters";
import type { IProduct } from "../../../../services/commerce/catalog.service";
import { getOnlineAvailabilityAction } from "../../../../services/commerce/storefront.service";
import {
  STOREFRONT_CART_KEY,
  saveStorefrontCart,
  type StorefrontCartItem,
} from "./StorefrontCatalog";

const EMPTY_CART: StorefrontCartItem[] = [];
let cachedRaw: string | null = null;
let cachedParsed: StorefrontCartItem[] = EMPTY_CART;

function getSnapshot(): StorefrontCartItem[] {
  try {
    const raw = localStorage.getItem(STOREFRONT_CART_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    cachedParsed = raw ? (JSON.parse(raw) as StorefrontCartItem[]) : EMPTY_CART;
    return cachedParsed;
  } catch {
    return EMPTY_CART;
  }
}

function getServerSnapshot(): StorefrontCartItem[] {
  return EMPTY_CART;
}

function subscribe(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener("cartsync-storefront-cart", handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener("cartsync-storefront-cart", handler);
  };
}

export interface StorefrontProductDetailProps {
  product: IProduct;
}

export function StorefrontProductDetail({
  product,
}: StorefrontProductDetailProps) {
  const router = useRouter();
  const cart = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const variants = product.variants ?? [];

  const [selectedVarKey, setSelectedVarKey] = useState(
    () => variants[0]?.id ?? variants[0]?.sku ?? ""
  );
  const [availability, setAvailability] = useState<{
    availableStock: number;
    inStock: boolean;
  } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const activeVariant =
    variants.find((v) => (v.id ?? v.sku) === selectedVarKey) ?? variants[0];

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
      } finally {
        if (!cancelled) setIsChecking(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedVarKey]);

  const thumb = product.thumbnailUrl || product.imageUrl;
  const sellingPrice = activeVariant?.sellingPrice ?? 0;
  const discountPrice = activeVariant?.discountPrice;
  const hasDiscount =
    typeof discountPrice === "number" &&
    discountPrice > 0 &&
    discountPrice < sellingPrice;
  const unitPrice = hasDiscount ? discountPrice! : sellingPrice;
  const colorAttr = activeVariant?.attributes?.color ?? activeVariant?.color;

  const handleAdd = (goToCheckout: boolean) => {
    if (!activeVariant) return;
    const variantId = activeVariant.id ?? activeVariant.sku;
    const label = [
      activeVariant.attributes?.size ?? activeVariant.size,
      activeVariant.attributes?.color ?? activeVariant.color,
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
            sku: activeVariant.sku,
            variantLabel: label,
            unitPrice,
            quantity: 1,
            thumbnailUrl: thumb,
          },
        ];
    saveStorefrontCart(nextCart);
    if (goToCheckout) {
      router.push("/checkout");
    } else {
      setAddedFeedback(true);
      setTimeout(() => setAddedFeedback(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Shop
          </Link>
          <Link
            href="/checkout"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
          >
            <ShoppingBag className="h-4 w-4 text-[var(--color-primary)]" />
            Bag ({cart.reduce((s, c) => s + c.quantity, 0)})
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="aspect-square w-full bg-slate-100 dark:bg-slate-800">
            {thumb ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumb}
                alt={product.name}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <Package className="h-16 w-16" />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-center space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
              {siteConfig.appName} Apparel
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
              {product.name}
            </h1>
            {colorAttr && (
              <p className="mt-1 text-sm text-slate-500">Color: {colorAttr}</p>
            )}
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">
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

          {/* Size Selector Buttons */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Select Size
              </span>
              {isChecking ? (
                <span className="text-xs text-slate-400">Checking stock...</span>
              ) : availability ? (
                <span
                  className={`text-xs font-semibold ${
                    availability.inStock ? "text-emerald-600" : "text-red-500"
                  }`}
                >
                  {availability.inStock
                    ? `${availability.availableStock} remaining in online stock`
                    : "Out of stock"}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              {variants.map((v) => {
                const vKey = v.id ?? v.sku;
                const isSelected = vKey === selectedVarKey;
                const sizeLabel =
                  v.attributes?.size ?? v.size ?? v.name ?? "STD";
                return (
                  <button
                    key={vKey}
                    type="button"
                    onClick={() => setSelectedVarKey(vKey)}
                    className={`min-w-[52px] rounded-xl border px-4 py-2 text-sm font-bold transition-colors ${
                      isSelected
                        ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {sizeLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {addedFeedback && (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Added to your shopping bag!
            </div>
          )}

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              disabled={!activeVariant || availability?.inStock === false}
              onClick={() => handleAdd(false)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-900 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <ShoppingCart className="h-4 w-4" />
              Add to Bag
            </button>
            <button
              type="button"
              disabled={!activeVariant || availability?.inStock === false}
              onClick={() => handleAdd(true)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 py-3 text-sm font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
            >
              Express Checkout (COD / bKash)
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

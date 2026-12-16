"use client";

import { useSyncExternalStore } from "react";
import { siteConfig } from "../../../../config/site.config";
import type { IProductVariant } from "../../../../services/commerce/catalog.service";
import type { IOrder } from "../../../../services/commerce/order.service";
export {
  getProductTotalStock,
  getVariantAvailableStock,
  getVariantAvailableStock as getVariantStock,
} from "../../../../lib/storefront-stock";

export interface StorefrontCartItem {
  variantId: string;
  productId: string;
  productSlug?: string | null;
  productName: string;
  sku: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  maxStock?: number;
  thumbnailUrl?: string | null;
}

export const STOREFRONT_CART_KEY = `${siteConfig.appSlug}_storefront_cart`;
const STOREFRONT_CART_EVENT = "cartsync-storefront-cart";
const STOREFRONT_RECENT_ORDERS_KEY = `${siteConfig.appSlug}_storefront_recent_orders`;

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

export function useStorefrontCart(): StorefrontCartItem[] {
  return useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot
  );
}

export function saveStorefrontCart(items: StorefrontCartItem[]) {
  try {
    localStorage.setItem(STOREFRONT_CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(STOREFRONT_CART_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function addItemToStorefrontCart(
  currentCart: StorefrontCartItem[],
  newItem: StorefrontCartItem
): StorefrontCartItem[] {
  const existing = currentCart.find((c) => c.variantId === newItem.variantId);
  const next = existing
    ? currentCart.map((c) => {
        if (c.variantId !== newItem.variantId) return c;
        const desired = c.quantity + newItem.quantity;
        const capped =
          typeof newItem.maxStock === "number" && newItem.maxStock > 0
            ? Math.min(desired, newItem.maxStock)
            : desired;
        return { ...c, quantity: capped, maxStock: newItem.maxStock ?? c.maxStock };
      })
    : [...currentCart, newItem];
  saveStorefrontCart(next);
  return next;
}

export function updateStorefrontCartQty(
  currentCart: StorefrontCartItem[],
  variantId: string,
  delta: number
): StorefrontCartItem[] {
  const next = currentCart
    .map((item) => {
      if (item.variantId !== variantId) return item;
      const rawNext = item.quantity + delta;
      const capped =
        typeof item.maxStock === "number" && item.maxStock > 0
          ? Math.min(rawNext, item.maxStock)
          : rawNext;
      return { ...item, quantity: capped };
    })
    .filter((item) => item.quantity > 0);
  saveStorefrontCart(next);
  return next;
}

function getOrderInvoice(order: IOrder): string {
  return order.invoiceNumber || order.invoiceNo || order.id || "";
}

export function saveRecentStorefrontOrder(order: IOrder) {
  try {
    const raw = localStorage.getItem(STOREFRONT_RECENT_ORDERS_KEY);
    const existing = raw ? (JSON.parse(raw) as IOrder[]) : [];
    const invoice = getOrderInvoice(order);
    const normalized: IOrder = order.invoiceNumber
      ? order
      : { ...order, invoiceNumber: invoice };
    const filtered = existing.filter(
      (o) => getOrderInvoice(o) !== invoice && o.id !== order.id
    );
    const next = [normalized, ...filtered].slice(0, 10);
    localStorage.setItem(STOREFRONT_RECENT_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function findRecentStorefrontOrder(invoiceNumber: string): IOrder | null {
  try {
    const raw = localStorage.getItem(STOREFRONT_RECENT_ORDERS_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as IOrder[];
    const needle = invoiceNumber.trim().toLowerCase();
    if (!needle || needle === "undefined") return null;
    const match =
      list.find(
        (o) =>
          getOrderInvoice(o).toLowerCase() === needle ||
          (o.id ?? "").toLowerCase() === needle
      ) ?? null;
    if (!match) return null;
    return match.invoiceNumber
      ? match
      : { ...match, invoiceNumber: getOrderInvoice(match) };
  } catch {
    return null;
  }
}

// ── Variant & Product Helpers ──────────────────────────────────────────────

export function getVariantSize(v: IProductVariant): string {
  return (v.attributes?.size ?? v.size ?? "").trim();
}

export function getVariantColor(v: IProductVariant): string {
  return (v.attributes?.color ?? v.color ?? "").trim();
}

export function getVariantLabel(v: IProductVariant): string {
  return [getVariantSize(v), getVariantColor(v)].filter(Boolean).join(" / ");
}

export function getVariantPricing(v: IProductVariant | undefined) {
  const sellingPrice = Number(v?.sellingPrice ?? 0);
  const rawDiscount = v?.discountPrice != null ? Number(v.discountPrice) : null;
  const hasDiscount =
    rawDiscount !== null &&
    !Number.isNaN(rawDiscount) &&
    rawDiscount > 0 &&
    rawDiscount < sellingPrice;
  const unitPrice = hasDiscount ? rawDiscount : sellingPrice;
  const savings = hasDiscount ? sellingPrice - rawDiscount : 0;
  return { sellingPrice, discountPrice: rawDiscount, hasDiscount, unitPrice, savings };
}

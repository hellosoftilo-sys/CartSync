import type { IProduct, IProductVariant } from "../services/commerce/catalog.service";
import type { ICustomer } from "../services/commerce/customer.service";
import type { IOrder, IPosCheckoutDto } from "../services/commerce/order.service";

const DB_NAME = "cartsync_offline_pos";
const DB_VERSION = 1;

export const STORE_POS_CATALOG = "pos_catalog";
export const STORE_OFFLINE_ORDERS_QUEUE = "offline_orders_queue";
export const STORE_LOCAL_STOCK_DELTAS = "local_stock_deltas";

export type OfflineOrderStatus = "PENDING" | "SYNCING" | "FAILED";

export interface IOfflineCatalogVariant {
  variantId: string;
  sku: string;
  barcode: string | null;
  productName: string;
  variantName: string;
  sellingPrice: number;
  discountPrice: number | null;
  stockQty: number;
}

export interface IOfflineStoreSettings {
  appName: string;
  tagline?: string;
  branchId: string;
  branchName: string;
  branchCode?: string;
  branchAddress?: string | null;
  branchPhone?: string | null;
  cashierName?: string | null;
}

export interface IOfflineCatalogRecord {
  branchId: string;
  updatedAt: string;
  products: IProduct[];
  variants: IOfflineCatalogVariant[];
  customers: ICustomer[];
  storeSettings: IOfflineStoreSettings;
}

export interface IOfflineOrderQueueItem {
  clientOrderId: string;
  offlineReceiptNo: string;
  payload: IPosCheckoutDto;
  localCreatedAt: string;
  status: OfflineOrderStatus;
  errorMessage?: string;
  receiptOrder?: IOrder;
}

export interface ILocalStockDelta {
  key: string;
  branchId: string;
  variantId: string;
  qtySold: number;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB is not available in this environment."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_POS_CATALOG)) {
        db.createObjectStore(STORE_POS_CATALOG, { keyPath: "branchId" });
      }

      if (!db.objectStoreNames.contains(STORE_OFFLINE_ORDERS_QUEUE)) {
        const orderStore = db.createObjectStore(STORE_OFFLINE_ORDERS_QUEUE, {
          keyPath: "clientOrderId",
        });
        orderStore.createIndex("localCreatedAt", "localCreatedAt", {
          unique: false,
        });
        orderStore.createIndex("status", "status", { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_LOCAL_STOCK_DELTAS)) {
        const deltaStore = db.createObjectStore(STORE_LOCAL_STOCK_DELTAS, {
          keyPath: "key",
        });
        deltaStore.createIndex("branchId", "branchId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open IndexedDB."));
  });
}

function txRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed."));
  });
}

function waitForTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
  });
}

export function generateClientOrderId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

let inMemorySeqFallback = 0;

export function generateOfflineReceiptNo(date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const yymmdd = `${yy}${mm}${dd}`;

  let seq = 1;
  if (typeof window !== "undefined") {
    try {
      const storageKey = `cartsync_offline_seq_${yymmdd}`;
      const current = Number(window.localStorage.getItem(storageKey) || "0");
      seq = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
      window.localStorage.setItem(storageKey, String(seq));
    } catch {
      inMemorySeqFallback += 1;
      seq = inMemorySeqFallback;
    }
  } else {
    inMemorySeqFallback += 1;
    seq = inMemorySeqFallback;
  }

  return `OFF-${yymmdd}-${String(seq).padStart(4, "0")}`;
}

export function extractVariantStockForBranch(
  variant: IProductVariant,
  branchId: string
): number {
  const stocks = variant.inventories ?? variant.stocks ?? [];
  if (!branchId) {
    return stocks.reduce((sum, st) => {
      const avail =
        st.availableQty ??
        st.availableStock ??
        Number(st.stockQty ?? st.physicalStock ?? 0) -
          Number(st.reservedQty ?? st.reservedStock ?? 0);
      return sum + Number(avail || 0);
    }, 0);
  }
  const match = stocks.find((st) => st.branchId === branchId);
  if (!match) return 0;
  const avail =
    match.availableQty ??
    match.availableStock ??
    Number(match.stockQty ?? match.physicalStock ?? 0) -
      Number(match.reservedQty ?? match.reservedStock ?? 0);
  return Number(avail || 0);
}

export function flattenCatalogVariants(
  products: IProduct[],
  branchId: string
): IOfflineCatalogVariant[] {
  const entries: IOfflineCatalogVariant[] = [];
  for (const product of products) {
    for (const variant of product.variants ?? []) {
      const variantName =
        variant.name ||
        [
          variant.attributes?.size ?? variant.size,
          variant.attributes?.color ?? variant.color,
        ]
          .filter(Boolean)
          .join(" / ") ||
        variant.sku;
      entries.push({
        variantId: variant.id ?? variant.sku,
        sku: variant.sku,
        barcode: variant.barcode ?? null,
        productName: product.name,
        variantName,
        sellingPrice: Number(variant.sellingPrice ?? 0),
        discountPrice:
          typeof variant.discountPrice === "number"
            ? variant.discountPrice
            : null,
        stockQty: extractVariantStockForBranch(variant, branchId),
      });
    }
  }
  return entries;
}

export async function savePosCatalog(params: {
  branchId: string;
  products: IProduct[];
  customers?: ICustomer[];
  storeSettings: IOfflineStoreSettings;
}): Promise<void> {
  if (!isIndexedDbAvailable() || !params.branchId) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_POS_CATALOG, "readwrite");
    const store = tx.objectStore(STORE_POS_CATALOG);
    const existing = await txRequest<IOfflineCatalogRecord | undefined>(
      store.get(params.branchId)
    );
    const mergedCustomers =
      params.customers && params.customers.length > 0
        ? params.customers
        : (existing?.customers ?? []);

    const record: IOfflineCatalogRecord = {
      branchId: params.branchId,
      updatedAt: new Date().toISOString(),
      products: params.products,
      variants: flattenCatalogVariants(params.products, params.branchId),
      customers: mergedCustomers,
      storeSettings: params.storeSettings,
    };
    store.put(record);
    await waitForTx(tx);
  } finally {
    db.close();
  }
}

export async function upsertCachedCustomer(
  branchId: string,
  customer: ICustomer
): Promise<void> {
  if (!isIndexedDbAvailable() || !branchId) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_POS_CATALOG, "readwrite");
    const store = tx.objectStore(STORE_POS_CATALOG);
    const existing = await txRequest<IOfflineCatalogRecord | undefined>(
      store.get(branchId)
    );
    if (!existing) return;
    const customers = existing.customers ?? [];
    const idx = customers.findIndex(
      (c) => c.id === customer.id || c.phone === customer.phone
    );
    const nextCustomers =
      idx >= 0
        ? customers.map((c, i) => (i === idx ? customer : c))
        : [customer, ...customers];
    store.put({
      ...existing,
      customers: nextCustomers,
    });
    await waitForTx(tx);
  } finally {
    db.close();
  }
}

export async function getPosCatalog(
  branchId: string
): Promise<IOfflineCatalogRecord | null> {
  if (!isIndexedDbAvailable() || !branchId) return null;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_POS_CATALOG, "readonly");
    const store = tx.objectStore(STORE_POS_CATALOG);
    const record = await txRequest<IOfflineCatalogRecord | undefined>(
      store.get(branchId)
    );
    return record ?? null;
  } finally {
    db.close();
  }
}

export async function enqueueOfflineOrder(
  order: IOfflineOrderQueueItem
): Promise<void> {
  if (!isIndexedDbAvailable()) {
    throw new Error("IndexedDB is not available for offline order queueing.");
  }
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(
      [STORE_OFFLINE_ORDERS_QUEUE, STORE_LOCAL_STOCK_DELTAS],
      "readwrite"
    );
    const orderStore = tx.objectStore(STORE_OFFLINE_ORDERS_QUEUE);
    const deltaStore = tx.objectStore(STORE_LOCAL_STOCK_DELTAS);

    orderStore.put(order);

    const branchId = order.payload.branchId;
    for (const item of order.payload.items) {
      const key = `${branchId}::${item.variantId}`;
      const existing = await txRequest<ILocalStockDelta | undefined>(
        deltaStore.get(key)
      );
      const nextQty = (existing?.qtySold ?? 0) + item.quantity;
      deltaStore.put({
        key,
        branchId,
        variantId: item.variantId,
        qtySold: nextQty,
      } satisfies ILocalStockDelta);
    }

    await waitForTx(tx);
  } finally {
    db.close();
  }
}

export async function getAllOfflineOrders(): Promise<IOfflineOrderQueueItem[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_OFFLINE_ORDERS_QUEUE, "readonly");
    const store = tx.objectStore(STORE_OFFLINE_ORDERS_QUEUE);
    const items = await txRequest<IOfflineOrderQueueItem[]>(store.getAll());
    return (items ?? []).sort((a, b) =>
      a.localCreatedAt.localeCompare(b.localCreatedAt)
    );
  } finally {
    db.close();
  }
}

export async function getPendingOfflineOrders(): Promise<
  IOfflineOrderQueueItem[]
> {
  const all = await getAllOfflineOrders();
  return all.filter((o) => o.status === "PENDING");
}

export async function updateOfflineOrderStatus(
  clientOrderId: string,
  status: OfflineOrderStatus,
  errorMessage?: string
): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_OFFLINE_ORDERS_QUEUE, "readwrite");
    const store = tx.objectStore(STORE_OFFLINE_ORDERS_QUEUE);
    const existing = await txRequest<IOfflineOrderQueueItem | undefined>(
      store.get(clientOrderId)
    );
    if (!existing) return;
    store.put({
      ...existing,
      status,
      errorMessage,
    });
    await waitForTx(tx);
  } finally {
    db.close();
  }
}

export async function removeOfflineOrderAndClearDeltas(
  clientOrderId: string
): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(
      [STORE_OFFLINE_ORDERS_QUEUE, STORE_LOCAL_STOCK_DELTAS],
      "readwrite"
    );
    const orderStore = tx.objectStore(STORE_OFFLINE_ORDERS_QUEUE);
    const deltaStore = tx.objectStore(STORE_LOCAL_STOCK_DELTAS);

    const existingOrder = await txRequest<IOfflineOrderQueueItem | undefined>(
      orderStore.get(clientOrderId)
    );

    if (existingOrder) {
      const branchId = existingOrder.payload.branchId;
      for (const item of existingOrder.payload.items) {
        const key = `${branchId}::${item.variantId}`;
        const existingDelta = await txRequest<ILocalStockDelta | undefined>(
          deltaStore.get(key)
        );
        if (existingDelta) {
          const remaining = existingDelta.qtySold - item.quantity;
          if (remaining <= 0) {
            deltaStore.delete(key);
          } else {
            deltaStore.put({
              ...existingDelta,
              qtySold: remaining,
            });
          }
        }
      }
      orderStore.delete(clientOrderId);
    }

    await waitForTx(tx);
  } finally {
    db.close();
  }
}

export async function getLocalStockDeltasMap(
  branchId: string
): Promise<Record<string, number>> {
  if (!isIndexedDbAvailable() || !branchId) return {};
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_LOCAL_STOCK_DELTAS, "readonly");
    const store = tx.objectStore(STORE_LOCAL_STOCK_DELTAS);
    const index = store.index("branchId");
    const records = await txRequest<ILocalStockDelta[]>(index.getAll(branchId));
    const map: Record<string, number> = {};
    for (const rec of records ?? []) {
      if (rec.qtySold > 0) {
        map[rec.variantId] = (map[rec.variantId] ?? 0) + rec.qtySold;
      }
    }
    return map;
  } finally {
    db.close();
  }
}

export function applyStockDeltasToProducts(
  products: IProduct[],
  branchId: string,
  deltasMap: Record<string, number>
): IProduct[] {
  const hasDeltas = Object.keys(deltasMap).length > 0;
  if (!hasDeltas) return products;

  return products.map((product) => ({
    ...product,
    variants: (product.variants ?? []).map((variant) => {
      const vid = variant.id ?? variant.sku;
      const soldQty = deltasMap[vid] ?? 0;
      if (soldQty <= 0) return variant;

      const adjustList = (list?: IProductVariant["inventories"]) =>
        list?.map((st) => {
          if (branchId && st.branchId !== branchId) return st;
          const curAvail =
            st.availableQty ??
            st.availableStock ??
            Number(st.stockQty ?? st.physicalStock ?? 0) -
              Number(st.reservedQty ?? st.reservedStock ?? 0);
          const nextAvail = Math.max(0, Number(curAvail) - soldQty);
          return {
            ...st,
            availableQty: nextAvail,
            availableStock: nextAvail,
          };
        });

      return {
        ...variant,
        inventories: adjustList(variant.inventories),
        stocks: adjustList(variant.stocks),
      };
    }),
  }));
}

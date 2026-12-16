import type { ICashShift } from "../services/cash-shifts.service";
import type { IBranch } from "../services/commerce/branch.service";
import type {
  IProduct,
  IProductVariant,
  IVariantBranchInventory,
} from "../services/commerce/catalog.service";
import type { ICustomer } from "../services/commerce/customer.service";
import type { IOrder, IPosCheckoutDto } from "../services/commerce/order.service";

const DB_NAME = "cartsync_offline_pos";
const DB_VERSION = 3;

export const STORE_POS_CATALOG = "pos_catalog";
export const STORE_OFFLINE_ORDERS_QUEUE = "offline_orders_queue";
export const STORE_LOCAL_STOCK_DELTAS = "local_stock_deltas";
export const STORE_BRANCHES = "branches";
export const STORE_POS_SESSION_STATE = "pos_session_state";
export const STORE_RECENT_RECEIPTS = "recent_receipts";

const RECEIPT_SESSION_PREFIX = "cartsync_receipt_";

const POS_SESSION_KEY = "active_session";
const ACTIVE_BRANCH_STORAGE_KEY = "cartsync_pos_active_branch_id";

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
  branchInventory?: IVariantBranchInventory[];
}

export interface IPosSessionState {
  key: string;
  activeBranchId?: string;
  activeShift?: ICashShift | null;
  registerOpen?: boolean;
  updatedAt: string;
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

      if (!db.objectStoreNames.contains(STORE_BRANCHES)) {
        db.createObjectStore(STORE_BRANCHES, { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains(STORE_POS_SESSION_STATE)) {
        db.createObjectStore(STORE_POS_SESSION_STATE, { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains(STORE_RECENT_RECEIPTS)) {
        const receiptStore = db.createObjectStore(STORE_RECENT_RECEIPTS, {
          keyPath: "id",
        });
        receiptStore.createIndex("invoiceNumber", "invoiceNumber", {
          unique: false,
        });
        receiptStore.createIndex("cachedAt", "cachedAt", { unique: false });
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

export function normalizeVariantBranchInventory(
  variant: IProductVariant
): IVariantBranchInventory[] {
  if (Array.isArray(variant.branchInventory) && variant.branchInventory.length > 0) {
    return variant.branchInventory
      .filter((entry) => Boolean(entry?.branchId))
      .map((entry) => ({
        branchId: String(entry.branchId),
        stockQty: Math.max(0, Number(entry.stockQty ?? 0)),
      }));
  }

  const stocks = variant.inventories ?? variant.stocks ?? [];
  return stocks
    .filter((st) => Boolean(st?.branchId))
    .map((st) => {
      const avail =
        st.availableQty ??
        st.availableStock ??
        Number(st.stockQty ?? st.physicalStock ?? 0) -
          Number(st.reservedQty ?? st.reservedStock ?? 0);
      return {
        branchId: String(st.branchId),
        stockQty: Math.max(0, Number(avail || 0)),
      };
    });
}

export function getVariantStockForBranch(
  variant: IProductVariant,
  activeBranchId?: string | null,
  localStockDeltas: Record<string, number> = {}
): number {
  const branchInventory = normalizeVariantBranchInventory(variant);
  let baseStock = 0;

  if (branchInventory.length > 0) {
    if (!activeBranchId || activeBranchId === "ALL") {
      baseStock = branchInventory.reduce(
        (sum, entry) => sum + Number(entry.stockQty || 0),
        0
      );
    } else {
      const match = branchInventory.find(
        (entry) => entry.branchId === activeBranchId
      );
      baseStock = match ? Number(match.stockQty || 0) : 0;
    }
  } else {
    baseStock = Number(variant.stockQty ?? variant.totalStock ?? 0);
  }

  const delta =
    (variant.id ? localStockDeltas[variant.id] : undefined) ??
    (variant.sku ? localStockDeltas[variant.sku] : undefined) ??
    0;

  return Math.max(0, baseStock - Number(delta || 0));
}

export function extractVariantStockForBranch(
  variant: IProductVariant,
  branchId: string
): number {
  return getVariantStockForBranch(variant, branchId);
}

export function normalizeCatalogProducts(products: IProduct[]): IProduct[] {
  return products.map((product) => ({
    ...product,
    variants: (product.variants ?? []).map((variant) => {
      const branchInventory = normalizeVariantBranchInventory(variant);
      const totalStock =
        branchInventory.length > 0
          ? branchInventory.reduce((sum, entry) => sum + entry.stockQty, 0)
          : Math.max(0, Number(variant.totalStock ?? variant.stockQty ?? 0));
      return {
        ...variant,
        branchInventory,
        totalStock,
        stockQty:
          typeof variant.stockQty === "number" ? variant.stockQty : totalStock,
      };
    }),
  }));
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
      const branchInventory = normalizeVariantBranchInventory(variant);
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
        stockQty: getVariantStockForBranch(variant, branchId),
        branchInventory,
      });
    }
  }
  return entries;
}

export function getStoredActiveBranchId(): string {
  if (typeof window === "undefined") return "";
  try {
    const val = window.localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY) || "";
    return val === "ALL" ? "" : val;
  } catch {
    return "";
  }
}

export function setStoredActiveBranchId(branchId: string): void {
  if (typeof window === "undefined" || !branchId || branchId === "ALL") return;
  try {
    window.localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, branchId);
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveCachedBranches(branches: IBranch[]): Promise<void> {
  if (!isIndexedDbAvailable() || branches.length === 0) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_BRANCHES, "readwrite");
    const store = tx.objectStore(STORE_BRANCHES);
    store.clear();
    for (const branch of branches) {
      store.put(branch);
    }
    await waitForTx(tx);
  } finally {
    db.close();
  }
}

export async function getCachedBranches(): Promise<IBranch[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_BRANCHES, "readonly");
    const store = tx.objectStore(STORE_BRANCHES);
    const items = await txRequest<IBranch[]>(store.getAll());
    return items ?? [];
  } finally {
    db.close();
  }
}

export async function savePosSessionState(
  patch: Partial<Omit<IPosSessionState, "key" | "updatedAt">>
): Promise<void> {
  if (patch.activeBranchId && patch.activeBranchId !== "ALL") {
    setStoredActiveBranchId(patch.activeBranchId);
  }
  if (!isIndexedDbAvailable()) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_POS_SESSION_STATE, "readwrite");
    const store = tx.objectStore(STORE_POS_SESSION_STATE);
    const existing = await txRequest<IPosSessionState | undefined>(
      store.get(POS_SESSION_KEY)
    );
    const next: IPosSessionState = {
      ...(existing ?? { key: POS_SESSION_KEY }),
      ...patch,
      key: POS_SESSION_KEY,
      updatedAt: new Date().toISOString(),
    };
    store.put(next);
    await waitForTx(tx);
  } finally {
    db.close();
  }
}

export async function getPosSessionState(): Promise<IPosSessionState | null> {
  if (!isIndexedDbAvailable()) return null;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction(STORE_POS_SESSION_STATE, "readonly");
    const store = tx.objectStore(STORE_POS_SESSION_STATE);
    const record = await txRequest<IPosSessionState | undefined>(
      store.get(POS_SESSION_KEY)
    );
    return record ?? null;
  } finally {
    db.close();
  }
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

    const normalizedProducts = normalizeCatalogProducts(params.products);
    const record: IOfflineCatalogRecord = {
      branchId: params.branchId,
      updatedAt: new Date().toISOString(),
      products: normalizedProducts,
      variants: flattenCatalogVariants(normalizedProducts, params.branchId),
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
        branchInventory: variant.branchInventory?.map((bi) => {
          if (branchId && branchId !== "ALL" && bi.branchId !== branchId) {
            return bi;
          }
          return {
            ...bi,
            stockQty: Math.max(0, Number(bi.stockQty ?? 0) - soldQty),
          };
        }),
      };
    }),
  }));
}

interface CachedReceiptRecord {
  id: string;
  invoiceNumber: string;
  cachedAt: string;
  order: IOrder;
}

export async function cacheReceiptOrder(order: IOrder): Promise<void> {
  if (!order) return;
  const keyId = order.id || order.invoiceNumber || order.invoiceNo || "";
  if (!keyId) return;
  const invoiceNumber = order.invoiceNumber || order.invoiceNo || keyId;

  // 1. Instant synchronous sessionStorage cache (< 1ms read)
  if (typeof window !== "undefined" && typeof window.sessionStorage !== "undefined") {
    try {
      const serialized = JSON.stringify(order);
      window.sessionStorage.setItem(`${RECEIPT_SESSION_PREFIX}${keyId}`, serialized);
      if (invoiceNumber && invoiceNumber !== keyId) {
        window.sessionStorage.setItem(
          `${RECEIPT_SESSION_PREFIX}${invoiceNumber}`,
          serialized
        );
      }
    } catch {
      // Ignore sessionStorage quota errors
    }
  }

  // 2. Persistent IndexedDB recent_receipts cache
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(STORE_RECENT_RECEIPTS, "readwrite");
    const store = tx.objectStore(STORE_RECENT_RECEIPTS);
    const record: CachedReceiptRecord = {
      id: keyId,
      invoiceNumber,
      cachedAt: new Date().toISOString(),
      order,
    };
    store.put(record);
    await waitForTx(tx);
  } catch {
    // Ignore IndexedDB write errors
  }
}

export async function getCachedReceiptOrder(
  idOrInvoice: string
): Promise<IOrder | null> {
  const key = decodeURIComponent(idOrInvoice || "").trim();
  if (!key) return null;

  // 1. Instant sessionStorage check (< 1ms)
  if (typeof window !== "undefined" && typeof window.sessionStorage !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(`${RECEIPT_SESSION_PREFIX}${key}`);
      if (raw) {
        return JSON.parse(raw) as IOrder;
      }
    } catch {
      // Ignore sessionStorage parse errors
    }
  }

  if (!isIndexedDbAvailable()) return null;

  // 2. Check IndexedDB recent_receipts (by id or invoiceNumber)
  try {
    const db = await openOfflineDb();
    const tx = db.transaction(
      [STORE_RECENT_RECEIPTS, STORE_OFFLINE_ORDERS_QUEUE],
      "readonly"
    );
    const receiptStore = tx.objectStore(STORE_RECENT_RECEIPTS);
    const byId = await txRequest<CachedReceiptRecord | undefined>(
      receiptStore.get(key)
    );
    if (byId?.order) {
      return byId.order;
    }

    const invoiceIdx = receiptStore.index("invoiceNumber");
    const byInvoice = await txRequest<CachedReceiptRecord | undefined>(
      invoiceIdx.get(key)
    );
    if (byInvoice?.order) {
      return byInvoice.order;
    }

    // 3. Check offline_orders_queue (by clientOrderId or offlineReceiptNo)
    const queueStore = tx.objectStore(STORE_OFFLINE_ORDERS_QUEUE);
    const queuedDirect = await txRequest<IOfflineOrderQueueItem | undefined>(
      queueStore.get(key)
    );
    if (queuedDirect?.receiptOrder) {
      return queuedDirect.receiptOrder;
    }

    const allQueued = await txRequest<IOfflineOrderQueueItem[]>(
      queueStore.getAll()
    );
    const matchedQueued = allQueued.find(
      (q) => q.clientOrderId === key || q.offlineReceiptNo === key
    );
    if (matchedQueued?.receiptOrder) {
      return matchedQueued.receiptOrder;
    }
  } catch {
    // Ignore IndexedDB read errors
  }

  return null;
}

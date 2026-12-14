/**
 * Lightweight client-side Stale-While-Revalidate (SWR) cache for master data
 * and catalog queries across route transitions.
 */

export interface CacheEntry<T> {
  data: T;
  updatedAt: number;
  staleTime: number;
}

type CacheListener = () => void;

const cacheStore = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<CacheListener>>();

export const CACHE_KEYS = {
  branches: "master:branches",
  categories: "master:categories",
  brands: "master:brands",
  settings: "master:settings",
  products: "master:products",
  posProducts: (branchId: string) => `pos:products:${branchId || "ALL"}`,
  inventory: (branchId: string) => `inventory:list:${branchId || "ALL"}`,
  transfers: "inventory:transfers",
  orders: "orders:list",
  notifications: "notifications:list",
  analytics: (branchId: string, range: string) =>
    `analytics:overview:${branchId || "ALL"}:${range}`,
  deadStock: (paramsKey: string) => `dead-stock:${paramsKey}`,
} as const;

export const DEFAULT_STALE_TIMES = {
  master: 300_000, // 5 minutes for categories, brands, branches, settings
  catalog: 120_000, // 2 minutes for products catalog
  operational: 60_000, // 1 minute for inventory, orders, dead-stock, analytics
  notifications: 30_000, // 30s for notifications
} as const;

function notifyKey(key: string) {
  const subs = listeners.get(key);
  if (!subs) return;
  for (const cb of subs) {
    cb();
  }
}

export function subscribeCache(key: string, listener: CacheListener): () => void {
  let subs = listeners.get(key);
  if (!subs) {
    subs = new Set();
    listeners.set(key, subs);
  }
  subs.add(listener);
  return () => {
    subs?.delete(listener);
    if (subs && subs.size === 0) {
      listeners.delete(key);
    }
  };
}

const isClient = typeof window !== "undefined";

export function getCachedEntry<T>(key: string): CacheEntry<T> | undefined {
  if (!isClient) return undefined;
  return cacheStore.get(key) as CacheEntry<T> | undefined;
}

export function getCachedData<T>(key: string): T | undefined {
  if (!isClient) return undefined;
  return cacheStore.get(key)?.data as T | undefined;
}

export function isCacheStale(key: string, overrideStaleTime?: number): boolean {
  if (!isClient) return true;
  const entry = cacheStore.get(key);
  if (!entry) return true;
  const staleTime = overrideStaleTime ?? entry.staleTime;
  return Date.now() - entry.updatedAt > staleTime;
}

export function setCachedData<T>(
  key: string,
  data: T,
  staleTime: number = DEFAULT_STALE_TIMES.catalog
): void {
  if (!isClient) return;
  cacheStore.set(key, {
    data,
    updatedAt: Date.now(),
    staleTime,
  });
  notifyKey(key);
}

/**
 * Seeds the cache only if no entry exists or the existing entry is stale.
 */
export function seedCacheIfStale<T>(
  key: string,
  data: T,
  staleTime: number = DEFAULT_STALE_TIMES.catalog
): void {
  if (isCacheStale(key, staleTime)) {
    setCachedData(key, data, staleTime);
  }
}

export function mutateCache<T>(
  key: string,
  updater: T | ((prev: T | undefined) => T),
  staleTime?: number
): T {
  const prev = getCachedData<T>(key);
  const next =
    typeof updater === "function"
      ? (updater as (p: T | undefined) => T)(prev)
      : updater;
  const existingStaleTime =
    staleTime ?? cacheStore.get(key)?.staleTime ?? DEFAULT_STALE_TIMES.catalog;
  setCachedData(key, next, existingStaleTime);
  return next;
}

export function invalidateCache(keyOrPrefix: string): void {
  for (const key of Array.from(cacheStore.keys())) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      cacheStore.delete(key);
      notifyKey(key);
    }
  }
}

export async function fetchWithCache<T>(
  key: string,
  fetcher: () => Promise<T | null>,
  options?: { staleTime?: number; force?: boolean }
): Promise<T | null> {
  const staleTime = options?.staleTime ?? DEFAULT_STALE_TIMES.catalog;
  const existing = getCachedEntry<T>(key);

  if (existing && !options?.force) {
    const stale = Date.now() - existing.updatedAt > staleTime;
    if (!stale) {
      return existing.data;
    }
    // Stale-while-revalidate: trigger background refresh and return stale immediately
    void revalidateInFlight(key, fetcher, staleTime);
    return existing.data;
  }

  return revalidateInFlight(key, fetcher, staleTime);
}

async function revalidateInFlight<T>(
  key: string,
  fetcher: () => Promise<T | null>,
  staleTime: number
): Promise<T | null> {
  const existingPromise = inflightRequests.get(key) as
    | Promise<T | null>
    | undefined;
  if (existingPromise) {
    return existingPromise;
  }

  const promise = (async () => {
    try {
      const result = await fetcher();
      if (result !== null && result !== undefined) {
        setCachedData(key, result, staleTime);
      }
      return result;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

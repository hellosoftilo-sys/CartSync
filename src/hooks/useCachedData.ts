"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  DEFAULT_STALE_TIMES,
  fetchWithCache,
  getCachedData,
  isCacheStale,
  mutateCache,
  seedCacheIfStale,
  subscribeCache,
} from "../lib/client-cache";

export interface UseCachedDataOptions<T> {
  cacheKey: string;
  fetcher: () => Promise<T | null>;
  initialData?: T;
  staleTime?: number;
  enabled?: boolean;
}

export interface UseCachedDataResult<T> {
  data: T;
  isLoading: boolean;
  isValidating: boolean;
  refresh: (force?: boolean) => Promise<T | null>;
  mutate: (updater: T | ((prev: T) => T)) => void;
}

export function useCachedData<T>({
  cacheKey,
  fetcher,
  initialData,
  staleTime = DEFAULT_STALE_TIMES.catalog,
  enabled = true,
}: UseCachedDataOptions<T>): UseCachedDataResult<T> {
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const [isValidating, setIsValidating] = useState(false);

  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribeCache(cacheKey, onStoreChange),
    [cacheKey]
  );

  const getSnapshot = useCallback((): T | undefined => {
    return getCachedData<T>(cacheKey);
  }, [cacheKey]);

  const getServerSnapshot = useCallback((): T | undefined => {
    return initialData;
  }, [initialData]);

  const cachedValue = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  // Seed cache with initialData when missing or stale without synchronous setState
  useEffect(() => {
    if (initialData !== undefined) {
      seedCacheIfStale(cacheKey, initialData, staleTime);
    }
  }, [cacheKey, initialData, staleTime]);

  const refresh = useCallback(
    async (force = false): Promise<T | null> => {
      if (!enabled) return null;
      setIsValidating(true);
      try {
        return await fetchWithCache<T>(
          cacheKey,
          () => fetcherRef.current(),
          { staleTime, force }
        );
      } finally {
        setIsValidating(false);
      }
    },
    [cacheKey, enabled, staleTime]
  );

  // Background SWR revalidation if cache is missing or stale
  useEffect(() => {
    if (!enabled) return;
    if (!isCacheStale(cacheKey, staleTime)) return;
    let active = true;
    void fetchWithCache<T>(cacheKey, () => fetcherRef.current(), {
      staleTime,
      force: true,
    }).finally(() => {
      if (active) {
        setIsValidating(false);
      }
    });
    return () => {
      active = false;
    };
  }, [cacheKey, enabled, staleTime]);

  const mutate = useCallback(
    (updater: T | ((prev: T) => T)) => {
      mutateCache<T>(
        cacheKey,
        (prev) => {
          const base = prev !== undefined ? prev : (initialData as T);
          return typeof updater === "function"
            ? (updater as (p: T) => T)(base)
            : updater;
        },
        staleTime
      );
    },
    [cacheKey, initialData, staleTime]
  );

  const data = (cachedValue !== undefined ? cachedValue : initialData) as T;
  const isLoading = data === undefined;

  return {
    data,
    isLoading,
    isValidating,
    refresh,
    mutate,
  };
}

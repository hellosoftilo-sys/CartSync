"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getAllOfflineOrders,
  removeOfflineOrderAndClearDeltas,
  updateOfflineOrderStatus,
  type IOfflineOrderQueueItem,
} from "../lib/offline-pos-db";
import { posCheckoutAction } from "../services/commerce/order.service";

export interface UseOfflinePosSyncOptions {
  onSynced?: (syncedCount: number) => void;
  onSyncError?: (message: string) => void;
}

export function isNetworkOrTimeoutError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (error instanceof TypeError) return true;
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("failed to fetch") ||
      msg.includes("network") ||
      msg.includes("fetch") ||
      msg.includes("timeout") ||
      msg.includes("aborted") ||
      msg.includes("load failed")
    );
  }
  return false;
}

export function useOfflinePosSync(options: UseOfflinePosSyncOptions = {}) {
  const { onSynced, onSyncError } = options;
  const [isOnline, setIsOnline] = useState(true);
  const [queuedOrders, setQueuedOrders] = useState<IOfflineOrderQueueItem[]>(
    []
  );
  const [isSyncing, setIsSyncing] = useState(false);

  const syncInProgressRef = useRef(false);
  const onSyncedRef = useRef(onSynced);
  const onSyncErrorRef = useRef(onSyncError);

  useEffect(() => {
    onSyncedRef.current = onSynced;
    onSyncErrorRef.current = onSyncError;
  }, [onSynced, onSyncError]);

  const refreshQueue = useCallback(async () => {
    try {
      const orders = await getAllOfflineOrders();
      setQueuedOrders(orders);
      return orders;
    } catch {
      return [];
    }
  }, []);

  const syncQueue = useCallback(
    async (opts?: { includeFailed?: boolean; targetClientOrderId?: string }) => {
      if (syncInProgressRef.current) return { synced: 0, failed: 0 };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
        return { synced: 0, failed: 0 };
      }

      syncInProgressRef.current = true;
      setIsSyncing(true);
      let syncedCount = 0;
      let failedCount = 0;

      try {
        const allOrders = await getAllOfflineOrders();
        const candidates = allOrders.filter((order) => {
          if (opts?.targetClientOrderId) {
            return order.clientOrderId === opts.targetClientOrderId;
          }
          if (opts?.includeFailed) {
            return order.status === "PENDING" || order.status === "FAILED";
          }
          return order.status === "PENDING";
        });

        for (const order of candidates) {
          if (typeof navigator !== "undefined" && !navigator.onLine) {
            setIsOnline(false);
            break;
          }

          await updateOfflineOrderStatus(order.clientOrderId, "SYNCING");
          await refreshQueue();

          try {
            const res = await posCheckoutAction({
              ...order.payload,
              clientOrderId: order.clientOrderId,
            });

            if (res.success) {
              await removeOfflineOrderAndClearDeltas(order.clientOrderId);
              syncedCount += 1;
              continue;
            }

            const status = res.statusCode ?? 0;
            // 4xx validation/conflict errors mark FAILED without blocking subsequent orders
            if (status >= 400 && status < 500) {
              await updateOfflineOrderStatus(
                order.clientOrderId,
                "FAILED",
                res.message || `Server rejected order (${status})`
              );
              failedCount += 1;
              continue;
            }

            // 5xx / 503 backend unreachable: revert to PENDING and pause sync batch
            await updateOfflineOrderStatus(order.clientOrderId, "PENDING");
            break;
          } catch (err) {
            await updateOfflineOrderStatus(order.clientOrderId, "PENDING");
            if (isNetworkOrTimeoutError(err)) {
              if (typeof navigator !== "undefined" && !navigator.onLine) {
                setIsOnline(false);
              }
              break;
            }
            onSyncErrorRef.current?.(
              err instanceof Error ? err.message : "Sync failed unexpectedly."
            );
            break;
          }
        }

        await refreshQueue();

        if (syncedCount > 0) {
          onSyncedRef.current?.(syncedCount);
        }
      } finally {
        syncInProgressRef.current = false;
        setIsSyncing(false);
      }

      return { synced: syncedCount, failed: failedCount };
    },
    [refreshQueue]
  );

  const retryOrder = useCallback(
    async (clientOrderId: string) => {
      await updateOfflineOrderStatus(clientOrderId, "PENDING", undefined);
      await refreshQueue();
      return syncQueue({ targetClientOrderId: clientOrderId });
    },
    [refreshQueue, syncQueue]
  );

  const discardOrder = useCallback(
    async (clientOrderId: string) => {
      await removeOfflineOrderAndClearDeltas(clientOrderId);
      await refreshQueue();
    },
    [refreshQueue]
  );

  // Initial mount: detect online status, load queue, and auto-sync if online
  useEffect(() => {
    let cancelled = false;
    void getAllOfflineOrders()
      .then((orders) => {
        if (cancelled) return;
        setQueuedOrders(orders);
        const initialOnline =
          typeof navigator !== "undefined" ? navigator.onLine : true;
        setIsOnline(initialOnline);
        const hasPending = orders.some((o) => o.status === "PENDING");
        if (initialOnline && hasPending) {
          void syncQueue();
        }
      })
      .catch(() => {
        // Ignore IndexedDB errors on mount
      });
    return () => {
      cancelled = true;
    };
  }, [syncQueue]);

  // Listen to browser online / offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncQueue]);

  const pendingCount = useMemo(
    () =>
      queuedOrders.filter(
        (o) => o.status === "PENDING" || o.status === "SYNCING"
      ).length,
    [queuedOrders]
  );

  const failedCount = useMemo(
    () => queuedOrders.filter((o) => o.status === "FAILED").length,
    [queuedOrders]
  );

  // Periodic 15-second background sync check while PENDING items exist
  useEffect(() => {
    if (!isOnline || pendingCount === 0) return;

    const timer = setInterval(() => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
        return;
      }
      void syncQueue();
    }, 15_000);

    return () => clearInterval(timer);
  }, [isOnline, pendingCount, syncQueue]);

  return {
    isOnline,
    setIsOnline,
    queuedOrders,
    pendingCount,
    failedCount,
    totalQueuedCount: queuedOrders.length,
    isSyncing,
    refreshQueue,
    syncNow: syncQueue,
    retryOrder,
    discardOrder,
  };
}

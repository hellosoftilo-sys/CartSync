"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Info,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  CACHE_KEYS,
  DEFAULT_STALE_TIMES,
  getCachedData,
  setCachedData,
} from "../../../../lib/client-cache";
import { formatBdt } from "../../../../lib/formatters";
import { getOrdersAction } from "../../../../services/commerce/order.service";
import { useToast } from "../../../shared/ToastProvider";
import {
  getMyNotifications,
  getVapidPublicKey,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeDevicePush,
} from "../../../../services/core/notification.service";
import type {
  INotification,
  NotificationType,
} from "../../../../types/notification.types";

const POLL_INTERVAL_MS = 15_000;

function playOrderAlertChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1174.66, now + 0.08);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  } catch {
    // Ignore audio errors when blocked by browser autoplay policy
  }
}

type PushState = "checking" | "unsupported" | "denied" | "enabled" | "prompt";

const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const formatRelativeTime = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const getTypeConfig = (type: NotificationType) => {
  switch (type?.toUpperCase()) {
    case "SUCCESS":
      return {
        icon: CheckCircle2,
        badgeClass:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400",
      };
    case "WARNING":
      return {
        icon: AlertTriangle,
        badgeClass:
          "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case "ERROR":
      return {
        icon: AlertCircle,
        badgeClass:
          "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400",
      };
    case "SYSTEM":
      return {
        icon: Sparkles,
        badgeClass:
          "bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400",
      };
    default:
      return {
        icon: Info,
        badgeClass:
          "bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400",
      };
  }
};

export function NotificationBell() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const initialCached = getCachedData<{
    items: INotification[];
    unreadCount: number;
  }>(CACHE_KEYS.notifications);
  const [notifications, setNotifications] = useState<INotification[]>(
    () => initialCached?.items ?? []
  );
  const [unreadCount, setUnreadCount] = useState(
    () => initialCached?.unreadCount ?? 0
  );
  const [isLoading, setIsLoading] = useState(() => !initialCached);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [pushState, setPushState] = useState<PushState>("checking");
  const [isSubscribingPush, setIsSubscribingPush] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const knownOnlineOrderIdsRef = useRef<Set<string> | null>(null);
  const knownNotificationIdsRef = useRef<Set<string> | null>(null);
  const localOnlineNotifsRef = useRef<INotification[]>([]);
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const notifyNewOnlineOrder = useCallback(
    (order: {
      id: string;
      invoiceNumber?: string;
      customerName?: string | null;
      grandTotal?: number;
      createdAt?: string;
    }) => {
      if (!order.id) return;
      if (!knownOnlineOrderIdsRef.current) {
        knownOnlineOrderIdsRef.current = new Set();
      }
      if (knownOnlineOrderIdsRef.current.has(order.id)) return;
      knownOnlineOrderIdsRef.current.add(order.id);

      const invoice = order.invoiceNumber || order.id;
      const customer = order.customerName || "Customer";
      const total = formatBdt(Number(order.grandTotal ?? 0));
      const localId = `online-order-${order.id}`;

      const synthetic: INotification = {
        id: localId,
        title: `New Online Order ${invoice}`,
        body: `${customer} placed an order for ${total}`,
        type: "SUCCESS",
        isRead: false,
        link: "/dashboard/orders",
        createdAt: order.createdAt || new Date().toISOString(),
      };

      localOnlineNotifsRef.current = [
        synthetic,
        ...localOnlineNotifsRef.current.filter((n) => n.id !== localId),
      ].slice(0, 10);

      setNotifications((prev) => {
        if (prev.some((n) => n.id === localId)) return prev;
        return [synthetic, ...prev].slice(0, 25);
      });
      setUnreadCount((c) => c + 1);
      playOrderAlertChime();
      toastRef.current.success(
        `New Online Order ${invoice}: ${customer} (${total})`
      );
    },
    []
  );

  const fetchNotifications = useCallback(async () => {
    try {
      const [notifRes, ordersRes] = await Promise.all([
        getMyNotifications(1, 20),
        getOrdersAction({ channel: "ONLINE" }),
      ]);

      if (ordersRes.success && Array.isArray(ordersRes.data)) {
        if (knownOnlineOrderIdsRef.current === null) {
          knownOnlineOrderIdsRef.current = new Set(
            ordersRes.data.map((o) => o.id)
          );
        } else {
          for (const ord of ordersRes.data) {
            if (!knownOnlineOrderIdsRef.current.has(ord.id)) {
              notifyNewOnlineOrder(ord);
            }
          }
        }
      }

      if (notifRes.success && notifRes.data) {
        const backendItems = notifRes.data.items;
        if (knownNotificationIdsRef.current === null) {
          knownNotificationIdsRef.current = new Set(
            backendItems.map((n) => n.id)
          );
        } else {
          for (const n of backendItems) {
            if (!knownNotificationIdsRef.current.has(n.id) && !n.isRead) {
              knownNotificationIdsRef.current.add(n.id);
              playOrderAlertChime();
              toastRef.current.info(n.title);
            } else {
              knownNotificationIdsRef.current.add(n.id);
            }
          }
        }

        const merged = [
          ...localOnlineNotifsRef.current,
          ...backendItems.filter(
            (b) => !localOnlineNotifsRef.current.some((l) => l.id === b.id)
          ),
        ];
        const unreadLocal = localOnlineNotifsRef.current.filter(
          (l) => !l.isRead
        ).length;
        const totalUnread = notifRes.data.unreadCount + unreadLocal;

        setNotifications(merged);
        setUnreadCount(totalUnread);
        setCachedData(
          CACHE_KEYS.notifications,
          { items: merged, unreadCount: totalUnread },
          DEFAULT_STALE_TIMES.notifications
        );
      }
    } catch {
      // Fail silently on background poll
    } finally {
      setIsLoading(false);
    }
  }, [notifyNewOnlineOrder]);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      try {
        const res = await getMyNotifications(1, 20);
        if (active && res.success && res.data) {
          setNotifications(res.data.items);
          setUnreadCount(res.data.unreadCount);
          setCachedData(
            CACHE_KEYS.notifications,
            { items: res.data.items, unreadCount: res.data.unreadCount },
            DEFAULT_STALE_TIMES.notifications
          );
        }
      } catch {
        // Fail silently on background poll
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadInitial();

    const interval = setInterval(() => {
      void fetchNotifications();
    }, POLL_INTERVAL_MS);

    const handleFocus = () => {
      void fetchNotifications();
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "cartsync_latest_online_order_event" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as {
            id: string;
            invoiceNumber?: string;
            customerName?: string;
            grandTotal?: number;
            createdAt?: string;
          };
          notifyNewOnlineOrder(parsed);
        } catch {
          // Ignore malformed storage payload
        }
      }
    };
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("cartsync-online-orders");
      channel.onmessage = (event) => {
        if (event.data && typeof event.data === "object") {
          notifyNewOnlineOrder(
            event.data as {
              id: string;
              invoiceNumber?: string;
              customerName?: string;
              grandTotal?: number;
              createdAt?: string;
            }
          );
        }
      };
    }

    window.addEventListener("focus", handleFocus);
    window.addEventListener("notifications-refresh", handleFocus);
    window.addEventListener("storage", handleStorage);

    return () => {
      active = false;
      clearInterval(interval);
      channel?.close();
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("notifications-refresh", handleFocus);
      window.removeEventListener("storage", handleStorage);
    };
  }, [fetchNotifications, notifyNewOnlineOrder]);

  useEffect(() => {
    const checkPushSupport = async () => {
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setPushState("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        setPushState("denied");
        return;
      }

      try {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        if (reg) {
          const existingSub = await reg.pushManager.getSubscription();
          if (existingSub && Notification.permission === "granted") {
            setPushState("enabled");
            return;
          }
        }
      } catch {
        // Ignore registration check errors
      }

      setPushState("prompt");
    };

    void checkPushSupport();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleEnableDevicePush = async () => {
    if (pushState === "unsupported" || pushState === "denied") return;

    setIsSubscribingPush(true);
    setPushMessage(null);

    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushState(permission === "denied" ? "denied" : "prompt");
        setPushMessage(
          permission === "denied"
            ? "Browser notifications blocked. Allow them in site settings."
            : "Notification permission was dismissed."
        );
        return;
      }

      await navigator.serviceWorker.register("/sw.js");
      const readyReg = await navigator.serviceWorker.ready;

      const vapidRes = await getVapidPublicKey();
      const publicKey = vapidRes.data?.publicKey;
      if (!vapidRes.success || !publicKey) {
        setPushMessage(
          vapidRes.message || "Push server key is not configured."
        );
        return;
      }

      const applicationServerKey = urlBase64ToUint8Array(publicKey);
      const subscription = await readyReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });

      const subJson = subscription.toJSON();
      if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
        setPushMessage("Could not read browser push subscription keys.");
        return;
      }

      const saveRes = await subscribeDevicePush({
        endpoint: subJson.endpoint,
        expirationTime: subJson.expirationTime ?? null,
        keys: {
          p256dh: subJson.keys.p256dh,
          auth: subJson.keys.auth,
        },
        userAgent: navigator.userAgent,
      });

      if (saveRes.success) {
        setPushState("enabled");
        setPushMessage("Device push notifications enabled.");
      } else {
        setPushMessage(saveRes.message || "Failed to register device push.");
      }
    } catch {
      setPushMessage("Unable to enable push notifications on this device.");
    } finally {
      setIsSubscribingPush(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || isMarkingAll) return;
    const prevNotifications = notifications;
    const prevUnreadCount = unreadCount;
    const nextNotifications = notifications.map((item) => ({
      ...item,
      isRead: true,
    }));

    // Optimistic UI update
    localOnlineNotifsRef.current = localOnlineNotifsRef.current.map((item) => ({
      ...item,
      isRead: true,
    }));
    setNotifications(nextNotifications);
    setUnreadCount(0);
    setCachedData(
      CACHE_KEYS.notifications,
      { items: nextNotifications, unreadCount: 0 },
      DEFAULT_STALE_TIMES.notifications
    );
    setIsMarkingAll(true);
    try {
      const res = await markAllNotificationsRead();
      if (!res.success) {
        setNotifications(prevNotifications);
        setUnreadCount(prevUnreadCount);
        setCachedData(
          CACHE_KEYS.notifications,
          { items: prevNotifications, unreadCount: prevUnreadCount },
          DEFAULT_STALE_TIMES.notifications
        );
      }
    } catch {
      setNotifications(prevNotifications);
      setUnreadCount(prevUnreadCount);
      setCachedData(
        CACHE_KEYS.notifications,
        { items: prevNotifications, unreadCount: prevUnreadCount },
        DEFAULT_STALE_TIMES.notifications
      );
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleNotificationClick = async (item: INotification) => {
    if (!item.isRead) {
      const prevNotifications = notifications;
      const prevUnreadCount = unreadCount;
      const nextNotifications = notifications.map((n) =>
        n.id === item.id ? { ...n, isRead: true } : n
      );
      const nextUnread = Math.max(0, prevUnreadCount - 1);

      setNotifications(nextNotifications);
      setUnreadCount(nextUnread);
      setCachedData(
        CACHE_KEYS.notifications,
        { items: nextNotifications, unreadCount: nextUnread },
        DEFAULT_STALE_TIMES.notifications
      );

      localOnlineNotifsRef.current = localOnlineNotifsRef.current.map((n) =>
        n.id === item.id ? { ...n, isRead: true } : n
      );

      if (!item.id.startsWith("online-order-")) {
        void markNotificationRead(item.id).then((res) => {
          if (!res.success) {
            setNotifications(prevNotifications);
            setUnreadCount(prevUnreadCount);
            setCachedData(
              CACHE_KEYS.notifications,
              { items: prevNotifications, unreadCount: prevUnreadCount },
              DEFAULT_STALE_TIMES.notifications
            );
          }
        });
      }
    }
    if (item.link) {
      setOpen(false);
      router.push(item.link);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void fetchNotifications();
        }}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-950">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96 dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600 dark:bg-red-950/60 dark:text-red-400">
                  {unreadCount} new
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || isMarkingAll}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              {isMarkingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              Mark all read
            </button>
          </div>

          {/* Device Push Opt-in Bar */}
          {pushState !== "unsupported" && (
            <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  {pushState === "enabled" ? (
                    <BellRing className="h-3.5 w-3.5 text-emerald-500" />
                  ) : pushState === "denied" ? (
                    <BellOff className="h-3.5 w-3.5 text-red-500" />
                  ) : (
                    <Bell className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>
                    {pushState === "enabled"
                      ? "Device push active"
                      : pushState === "denied"
                        ? "Push blocked in browser"
                        : "Get instant desktop/mobile alerts"}
                  </span>
                </div>

                {pushState !== "enabled" && pushState !== "denied" && (
                  <button
                    type="button"
                    onClick={handleEnableDevicePush}
                    disabled={isSubscribingPush || pushState === "checking"}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: "var(--color-primary)" }}
                  >
                    {isSubscribingPush && (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    Enable Device Push
                  </button>
                )}
              </div>
              {pushMessage && (
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {pushMessage}
                </p>
              )}
            </div>
          )}

          {/* Notification List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
                  <Bell className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  You&apos;re all caught up
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  New alerts and activity updates will appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const { icon: TypeIcon, badgeClass } = getTypeConfig(item.type);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleNotificationClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                      !item.isRead
                        ? "bg-slate-50/70 dark:bg-slate-800/30"
                        : ""
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${badgeClass}`}
                    >
                      <TypeIcon className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`truncate text-xs font-semibold ${
                            item.isRead
                              ? "text-slate-700 dark:text-slate-300"
                              : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {item.title}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                          {!item.isRead && (
                            <span
                              className="h-2 w-2 rounded-full bg-red-500"
                              aria-label="Unread"
                            />
                          )}
                        </div>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {item.body}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

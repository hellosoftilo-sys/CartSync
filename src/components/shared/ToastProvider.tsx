"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { getHumanErrorMessage } from "../../lib/formatters";

export type ToastVariant = "success" | "warning" | "error" | "info";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  durationMs: number;
}

export interface ToastContextValue {
  showToast: (
    message: string,
    options?: { variant?: ToastVariant; durationMs?: number }
  ) => void;
  success: (message: string, durationMs?: number) => void;
  warning: (message: string, durationMs?: number) => void;
  error: (err: unknown, fallback?: string, durationMs?: number) => void;
  info: (message: string, durationMs?: number) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_TOASTS = 4;

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    container:
      "border-emerald-200/80 bg-emerald-600 text-white dark:border-emerald-800/80",
    icon: CheckCircle2,
  },
  warning: {
    container:
      "border-amber-200/80 bg-amber-500 text-slate-950 dark:border-amber-700",
    icon: AlertTriangle,
  },
  error: {
    container:
      "border-rose-200/80 bg-rose-600 text-white dark:border-rose-800/80",
    icon: XCircle,
  },
  info: {
    container:
      "border-slate-200 bg-slate-900 text-white dark:border-slate-700 dark:bg-slate-800",
    icon: Info,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      options?: { variant?: ToastVariant; durationMs?: number }
    ) => {
      const clean = message.trim();
      if (!clean) return;
      const variant = options?.variant ?? "info";
      const durationMs =
        options?.durationMs ?? (variant === "error" ? 5000 : 3500);
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => {
        const next = [...prev, { id, variant, message: clean, durationMs }];
        return next.slice(-MAX_TOASTS);
      });

      const timer = setTimeout(() => {
        dismiss(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message, durationMs) =>
        showToast(message, { variant: "success", durationMs }),
      warning: (message, durationMs) =>
        showToast(message, { variant: "warning", durationMs }),
      error: (err, fallback, durationMs) =>
        showToast(getHumanErrorMessage(err, fallback), {
          variant: "error",
          durationMs,
        }),
      info: (message, durationMs) =>
        showToast(message, { variant: "info", durationMs }),
      dismiss,
    }),
    [showToast, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Global Bottom-Right Toast Stack */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-full max-w-sm flex-col gap-2 pl-4 sm:pl-0"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.variant];
          const Icon = style.icon;
          const isWarning = item.variant === "warning";

          return (
            <div
              key={item.id}
              role={item.variant === "error" ? "alert" : "status"}
              className={`animate-toast-in pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg backdrop-blur-xs ${style.container}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1 leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className={`rounded-md p-0.5 transition-colors ${
                  isWarning
                    ? "text-slate-900/70 hover:bg-slate-900/10 hover:text-slate-950"
                    : "text-white/80 hover:bg-white/15 hover:text-white"
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

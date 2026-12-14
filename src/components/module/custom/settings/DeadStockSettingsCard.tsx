"use client";

import React, { useEffect, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Loader2,
  Save,
  ShieldAlert,
  X,
} from "lucide-react";
import type { DeadStockDays } from "../../../../services/commerce/dead-stock.service";
import {
  updateStoreSettingsAction,
  type IStoreSettings,
} from "../../../../services/custom/settings.service";
import { usePermission } from "../../../shared/PermissionProvider";

const THRESHOLD_OPTIONS: Array<{
  value: DeadStockDays;
  title: string;
  subtitle: string;
}> = [
  { value: 30, title: "1 Month", subtitle: "30 Days without sales" },
  { value: 60, title: "2 Months", subtitle: "60 Days without sales" },
  { value: 90, title: "3 Months", subtitle: "90 Days without sales" },
];

export interface DeadStockSettingsCardProps {
  initialSettings: IStoreSettings;
  loadError?: string | null;
}

export function DeadStockSettingsCard({
  initialSettings,
  loadError = null,
}: DeadStockSettingsCardProps) {
  const { hasPermission, isSuperAdmin } = usePermission();
  const canManageSettings = isSuperAdmin || hasPermission("settings.manage");

  const [enabled, setEnabled] = useState<boolean>(
    initialSettings.deadStockAlertEnabled
  );
  const [days, setDays] = useState<DeadStockDays>(
    initialSettings.deadStockAlertDays
  );
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleSave = () => {
    if (!canManageSettings) return;
    setToast(null);
    startTransition(async () => {
      const res = await updateStoreSettingsAction({
        deadStockAlertEnabled: enabled,
        deadStockAlertDays: days,
      });

      if (res.success && res.data) {
        setEnabled(res.data.deadStockAlertEnabled);
        setDays(res.data.deadStockAlertDays);
        setToast({
          type: "success",
          text: "Dead-stock alert settings saved.",
        });
      } else {
        setToast({
          type: "error",
          text: res.message || "Failed to save dead-stock alert settings.",
        });
      }
    });
  };

  return (
    <section
      id="dead-stock-settings"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      {toast && (
        <div
          role="status"
          className={`fixed top-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === "success"
              ? "border-emerald-200 bg-white text-emerald-800 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-emerald-300"
              : "border-rose-200 bg-white text-rose-800 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-300"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Dead-Stock Alert Automation
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Configure daily dead-stock notifications and the inactivity window
            used to flag slow-moving inventory.
          </p>
        </div>
        {!canManageSettings && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Read-only (requires settings.manage)
          </span>
        )}
      </div>

      {loadError && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Could not reach store settings API ({loadError}). Showing defaults.
        </div>
      )}

      <div className="mt-5 space-y-5">
        {/* Toggle Switch */}
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Enable Daily Dead-Stock Notifications
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically notify admins when products or variants exceed the
                unsold threshold.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Enable Daily Dead-Stock Notifications"
            disabled={!canManageSettings || isPending}
            onClick={() => setEnabled((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
              enabled
                ? "bg-[var(--color-primary)]"
                : "bg-slate-200 dark:bg-slate-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                enabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* 3 Radio Cards */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Dead-Stock Inactivity Threshold
          </label>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
            {THRESHOLD_OPTIONS.map((opt) => {
              const selected = days === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!canManageSettings || isPending}
                  onClick={() => setDays(opt.value)}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5 ring-1 ring-[var(--color-primary)]"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {opt.title} ({opt.value} Days)
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border-2 ${
                        selected
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] shadow-[inset_0_0_0_3px_white] dark:shadow-[inset_0_0_0_3px_rgb(15,23,42)]"
                          : "border-slate-300 dark:border-slate-600"
                      }`}
                    />
                  </div>
                  <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {opt.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={!canManageSettings || isPending}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save Alert Settings
          </button>
        </div>
      </div>
    </section>
  );
}

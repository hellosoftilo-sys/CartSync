"use client";

import React, { useState, useTransition } from "react";
import { Globe, MonitorSmartphone, ShieldAlert } from "lucide-react";
import { usePermission } from "../../../shared/PermissionProvider";
import {
  updateChannelConfigAction,
  type IChannelConfig,
} from "../../../../services/custom/channel.service";

export interface SalesChannelsCardProps {
  initialConfig: IChannelConfig;
  loadError?: string | null;
}

export function SalesChannelsCard({
  initialConfig,
  loadError,
}: SalesChannelsCardProps) {
  const { hasPermission } = usePermission();
  const canManageSettings = hasPermission("settings.manage");

  const [config, setConfig] = useState<IChannelConfig>(initialConfig);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleToggle = (
    key: "enableStorefront" | "enablePosTerminal",
    nextValue: boolean
  ) => {
    if (!canManageSettings) return;
    setStatusMessage(null);
    const previous = config;
    const optimistic = { ...config, [key]: nextValue };
    setConfig(optimistic);

    startTransition(async () => {
      const res = await updateChannelConfigAction({ [key]: nextValue });
      if (res.success && res.data) {
        setConfig(res.data);
        setStatusMessage({
          type: "success",
          text: "Sales channel configuration updated.",
        });
      } else {
        setConfig(previous);
        setStatusMessage({
          type: "error",
          text: res.message || "Failed to update channel configuration.",
        });
      }
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Sales Channels
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Control which customer & staff channels are active for this
            workspace.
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
          Could not reach channel config API ({loadError}). Showing defaults.
        </div>
      )}

      {statusMessage && (
        <div
          className={`mt-4 rounded-lg border px-3 py-2 text-xs font-medium ${
            statusMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
        {/* Online E-Commerce Storefront */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Online E-Commerce Storefront
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                When disabled, visiting <code className="font-mono">/</code>{" "}
                automatically redirects to Staff Login.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.enableStorefront}
            aria-label="Toggle Online E-Commerce Storefront"
            disabled={!canManageSettings || isPending}
            onClick={() =>
              handleToggle("enableStorefront", !config.enableStorefront)
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
              config.enableStorefront
                ? "bg-[var(--color-primary)]"
                : "bg-slate-200 dark:bg-slate-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                config.enableStorefront ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Counter POS Terminal */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <MonitorSmartphone className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Counter POS Terminal
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enable in-store point-of-sale checkout and barcode billing
                terminals.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.enablePosTerminal}
            aria-label="Toggle Counter POS Terminal"
            disabled={!canManageSettings || isPending}
            onClick={() =>
              handleToggle("enablePosTerminal", !config.enablePosTerminal)
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
              config.enablePosTerminal
                ? "bg-[var(--color-primary)]"
                : "bg-slate-200 dark:bg-slate-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                config.enablePosTerminal ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

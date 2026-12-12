"use client";

import React, { useState } from "react";
import {
  Clock,
  Cpu,
  Database,
  FolderArchive,
  RefreshCw,
} from "lucide-react";
import { getSystemHealth } from "../../../../services/core/system.service";
import type { ISystemHealth } from "../../../../types/system.types";

export interface SystemHealthCardsProps {
  initialHealth: ISystemHealth | null;
}

const BYTES_PER_MB = 1024 * 1024;

const formatUptime = (totalSeconds: number): string => {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "0d 0h 0m";
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${days}d ${hours}h ${minutes}m`;
};

const formatMB = (value: number): string => {
  if (!Number.isFinite(value)) return "0.0";
  return value >= 100 ? value.toFixed(0) : value.toFixed(1);
};

export function SystemHealthCards({ initialHealth }: SystemHealthCardsProps) {
  const [health, setHealth] = useState<ISystemHealth | null>(initialHealth);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      const res = await getSystemHealth();
      if (res.success && res.data) {
        setHealth(res.data);
      } else {
        setError(res.message || "Failed to refresh system health metrics.");
      }
    } catch {
      setError("Unable to reach the server for health metrics.");
    } finally {
      setIsRefreshing(false);
    }
  };

  const dbStatus = health?.database?.status?.toLowerCase();
  const isDbHealthy =
    dbStatus === "up" ||
    health?.status === "healthy";

  const usedMemMB = (health?.memory?.usedBytes ?? 0) / BYTES_PER_MB;
  const totalMemMB = (health?.memory?.totalBytes ?? 0) / BYTES_PER_MB;
  const rssMB = (health?.memory?.process?.rssBytes ?? 0) / BYTES_PER_MB;

  const uploadsTotalMB = health?.storage?.totalMb ?? 0;
  const uploadsFileCount = health?.storage?.fileCount ?? 0;
  const uploadsDir = health?.storage?.uploadsDir ?? "uploads";

  const memPercent = Math.min(
    100,
    Math.max(0, Math.round(health?.memory?.usagePercent ?? 0))
  );
  const memBarColor =
    memPercent >= 85
      ? "bg-red-500"
      : memPercent >= 70
      ? "bg-amber-500"
      : "bg-emerald-500";

  return (
    <section aria-labelledby="system-health-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3
            id="system-health-heading"
            className="text-base font-semibold text-foreground"
          >
            Server Health Overview
          </h3>
          <p className="text-xs text-muted-foreground">
            Live database latency, system memory, local uploads disk usage, and
            runtime environment
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Database Status */}
        <div className="rounded-xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">
              Database Status
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <Database className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                !health
                  ? "bg-muted text-muted-foreground"
                  : isDbHealthy
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  !health
                    ? "bg-muted-foreground"
                    : isDbHealthy
                    ? "bg-emerald-500"
                    : "bg-red-500"
                }`}
              />
              {health ? (isDbHealthy ? "Healthy" : "Degraded") : "Unavailable"}
            </span>

            {health?.database && (
              <span className="text-xs font-medium text-muted-foreground">
                {health.database.latencyMs} ms
              </span>
            )}
          </div>

          <p className="mt-2 truncate text-xs text-muted-foreground">
            {health?.database?.error
              ? health.database.error
              : "Ping latency & connection health"}
          </p>
        </div>

        {/* 2. Memory Usage */}
        <div className="rounded-xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">
              Memory Usage
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-xl font-bold tracking-tight text-foreground">
              {health?.memory
                ? `${formatMB(usedMemMB)} / ${formatMB(totalMemMB)} MB`
                : "—"}
            </p>
            <span className="text-xs font-semibold text-muted-foreground">
              {health?.memory ? `${memPercent}%` : "—"}
            </span>
          </div>

          <div
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={memPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="System memory usage"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${memBarColor}`}
              style={{ width: `${memPercent}%` }}
            />
          </div>

          <p className="mt-1.5 text-xs text-muted-foreground">
            {health?.memory
              ? `Node RSS: ${formatMB(rssMB)} MB`
              : "Process memory"}
          </p>
        </div>

        {/* 3. Local Uploads Storage */}
        <div className="rounded-xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">
              Local Uploads Storage
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <FolderArchive className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tracking-tight text-foreground">
              {health?.storage ? `${uploadsTotalMB.toFixed(2)} MB` : "—"}
            </p>
          </div>

          <p className="mt-2 truncate text-xs text-muted-foreground">
            {health?.storage
              ? `${uploadsFileCount.toLocaleString()} ${
                  uploadsFileCount === 1 ? "file" : "files"
                } in ${uploadsDir}/`
              : "Local VPS disk usage"}
          </p>
        </div>

        {/* 4. Server Uptime & Environment */}
        <div className="rounded-xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">
              Server Uptime &amp; Env
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tracking-tight text-foreground">
              {health?.system
                ? formatUptime(health.system.uptimeSeconds)
                : "—"}
            </p>
          </div>

          <p className="mt-2 truncate text-xs text-muted-foreground">
            {health?.system
              ? `${health.system.platform} (${health.system.arch}) · ${health.system.nodeVersion}`
              : "OS platform & Node runtime"}
          </p>
        </div>
      </div>
    </section>
  );
}

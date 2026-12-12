import React from "react";
import {
  Activity,
  ShieldCheck,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { IDashboardStat } from "../../../../services/core/dashboard.service";

const STAT_ICON_MAP: Record<
  NonNullable<IDashboardStat["icon"]>,
  LucideIcon
> = {
  Users,
  ShieldCheck,
  Activity,
  TrendingUp,
};

export interface OverviewStatsProps {
  stats: IDashboardStat[];
}

export function OverviewStats({ stats }: OverviewStatsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => {
        const Icon = (stat.icon ? STAT_ICON_MAP[stat.icon] : undefined) ?? TrendingUp;
        const trendColor =
          stat.trend === "up"
            ? "text-emerald-600 dark:text-emerald-400"
            : stat.trend === "down"
            ? "text-red-600 dark:text-red-400"
            : "text-slate-500 dark:text-slate-400";

        return (
          <div
            key={stat.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                {stat.label}
              </p>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {stat.value}
              </p>
              {stat.change && (
                <span className={`text-xs font-medium ${trendColor}`}>
                  {stat.change}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

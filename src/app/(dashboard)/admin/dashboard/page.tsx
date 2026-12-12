import React from "react";
import Link from "next/link";
import { OverviewStats } from "../../../../components/module/core/dashboard/OverviewStats";
import { siteConfig } from "../../../../config/site.config";
import { getSessionUser } from "../../../../services/core/auth.service";
import {
  getDashboardStats,
  type IDashboardStat,
} from "../../../../services/core/dashboard.service";

const FALLBACK_ADMIN_STATS: IDashboardStat[] = [
  {
    id: "total-users",
    label: "Total Users",
    value: "—",
    change: "Connect backend /dashboard/stats",
    trend: "neutral",
    icon: "Users",
  },
  {
    id: "active-admins",
    label: "Administrators",
    value: "—",
    trend: "neutral",
    icon: "ShieldCheck",
  },
  {
    id: "active-sessions",
    label: "Active Today",
    value: "—",
    trend: "neutral",
    icon: "Activity",
  },
  {
    id: "growth",
    label: "Workspace Mode",
    value: siteConfig.features.enablePublicLanding ? "Public SaaS" : "Private App",
    trend: "up",
    icon: "TrendingUp",
  },
];

export default async function AdminDashboardPage() {
  const [user, statsRes] = await Promise.all([
    getSessionUser(),
    getDashboardStats("admin"),
  ]);

  const stats =
    statsRes.success && Array.isArray(statsRes.data) && statsRes.data.length > 0
      ? statsRes.data
      : FALLBACK_ADMIN_STATS;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Welcome back{user?.name ? `, ${user.name}` : ""}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            System overview for {siteConfig.appName}.
          </p>
        </div>

        <Link
          href="/admin/dashboard/users"
          style={{ backgroundColor: "var(--color-primary)" }}
          className="inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
        >
          Manage Users
        </Link>
      </div>

      <OverviewStats stats={stats} />
    </div>
  );
}

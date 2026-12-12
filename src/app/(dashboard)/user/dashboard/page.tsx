import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OverviewStats } from "../../../../components/module/core/dashboard/OverviewStats";
import { siteConfig } from "../../../../config/site.config";
import {
  POS_ROUTE,
  hasDashboardManagementPermission,
  hasPermission,
} from "../../../../lib/auth-utils";
import { getSessionUser } from "../../../../services/core/auth.service";
import {
  getDashboardStats,
  type IDashboardStat,
} from "../../../../services/core/dashboard.service";
import { getMyPermissions } from "../../../../services/core/rbac.service";

const FALLBACK_USER_STATS: IDashboardStat[] = [
  {
    id: "activity",
    label: "Recent Activity",
    value: "—",
    change: "Connect backend /dashboard/stats",
    trend: "neutral",
    icon: "Activity",
  },
  {
    id: "account-status",
    label: "Account Status",
    value: "Active",
    trend: "up",
    icon: "ShieldCheck",
  },
];

export default async function UserDashboardPage() {
  const [user, permissionsRes, statsRes] = await Promise.all([
    getSessionUser(),
    getMyPermissions(),
    getDashboardStats("user"),
  ]);

  if (user) {
    const userWithPerms = {
      ...user,
      permissions:
        permissionsRes.success && permissionsRes.data
          ? permissionsRes.data.effectivePermissions ?? []
          : user.permissions,
    };
    if (
      !hasDashboardManagementPermission(userWithPerms) &&
      hasPermission(userWithPerms, "pos.checkout")
    ) {
      redirect(POS_ROUTE);
    }
  }

  const stats =
    statsRes.success && Array.isArray(statsRes.data) && statsRes.data.length > 0
      ? statsRes.data
      : FALLBACK_USER_STATS;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Welcome back{user?.name ? `, ${user.name}` : ""}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Your personal workspace in {siteConfig.appName}.
          </p>
        </div>

        <Link
          href="/my-profile"
          style={{ backgroundColor: "var(--color-primary)" }}
          className="inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
        >
          View Profile
        </Link>
      </div>

      <OverviewStats stats={stats} />
    </div>
  );
}

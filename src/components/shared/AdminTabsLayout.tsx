"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  HardDrive,
  Mail,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { usePermission } from "./PermissionProvider";

export type AdminHubType = "users" | "system";

interface IAdminTab {
  label: string;
  href: string;
  icon: LucideIcon;
  matchPaths: string[];
  permission?: string;
}

const ADMIN_HUB_TABS: Record<AdminHubType, IAdminTab[]> = {
  users: [
    {
      label: "All Users",
      href: "/admin/users",
      icon: Users,
      matchPaths: ["/admin/users", "/admin/dashboard/users"],
    },
    {
      label: "Manage Admins",
      href: "/admin/admins",
      icon: Shield,
      matchPaths: ["/admin/admins", "/admin/dashboard/admins"],
    },
    {
      label: "Roles & Permissions",
      href: "/admin/roles",
      icon: ShieldCheck,
      matchPaths: ["/admin/roles"],
      permission: "roles.manage",
    },
  ],
  system: [
    {
      label: "General Settings",
      href: "/admin/settings",
      icon: Settings,
      matchPaths: ["/admin/settings", "/admin/dashboard/settings"],
    },
    {
      label: "Notifications & Email",
      href: "/admin/notifications",
      icon: Mail,
      matchPaths: ["/admin/notifications"],
      permission: "notifications.manage",
    },
    {
      label: "System & Backups",
      href: "/admin/system",
      icon: HardDrive,
      matchPaths: ["/admin/system"],
      permission: "system.manage",
    },
    {
      label: "Activity Logs",
      href: "/admin/activity-logs",
      icon: Activity,
      matchPaths: ["/admin/activity-logs", "/admin/dashboard/audit-logs"],
    },
  ],
};

function detectHub(pathname: string): AdminHubType {
  const isUsersHub = ADMIN_HUB_TABS.users.some((tab) =>
    tab.matchPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  );
  return isUsersHub ? "users" : "system";
}

export interface AdminTabsLayoutProps {
  hub?: AdminHubType;
  children: React.ReactNode;
}

export function AdminTabsLayout({ hub, children }: AdminTabsLayoutProps) {
  const pathname = usePathname();
  const { hasPermission } = usePermission();

  const activeHub = hub ?? detectHub(pathname);
  const visibleTabs = ADMIN_HUB_TABS[activeHub].filter(
    (tab) => !tab.permission || hasPermission(tab.permission)
  );

  return (
    <div>
      <div className="mb-6 border-b border-border">
        <nav
          aria-label={
            activeHub === "users"
              ? "Users and access navigation"
              : "System and settings navigation"
          }
          className="scrollbar-thin flex items-center gap-1 overflow-x-auto"
        >
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.matchPaths.some(
              (p) => pathname === p || pathname.startsWith(`${p}/`)
            );

            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? "border-[var(--color-primary)] text-[var(--color-primary)]"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {children}
    </div>
  );
}

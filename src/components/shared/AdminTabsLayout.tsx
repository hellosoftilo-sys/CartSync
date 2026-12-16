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
      <div className="mb-5 border-b border-border pb-2 md:mb-6 md:pb-0">
        <nav
          aria-label={
            activeHub === "users"
              ? "Users and access navigation"
              : "System and settings navigation"
          }
          className="no-scrollbar -mx-3.5 flex items-center gap-1.5 overflow-x-auto px-3.5 md:mx-0 md:gap-1 md:px-0"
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
                className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-colors active:scale-95 md:rounded-none md:border-b-2 md:px-3 md:py-3 md:text-sm md:font-medium ${
                  isActive
                    ? "bg-[var(--color-primary)] text-white md:border-[var(--color-primary)] md:bg-transparent md:text-[var(--color-primary)]"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 md:border-0 md:border-b-2 md:border-transparent md:bg-transparent md:text-slate-500 md:hover:border-slate-300 md:hover:bg-transparent md:hover:text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 md:dark:bg-transparent md:dark:text-slate-400"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 md:h-4 md:w-4" aria-hidden="true" />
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

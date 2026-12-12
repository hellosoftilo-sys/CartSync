"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Globe,
  KeyRound,
  LogOut,
  Menu,
  User as UserIcon,
} from "lucide-react";
import { getNavItemsByRole } from "../../config/navigation.config";
import { siteConfig } from "../../config/site.config";
import { getInitials } from "../../lib/formatters";
import { logoutAction } from "../../services/core/auth.service";
import type { IAuthUser } from "../../types/user";
import { NotificationBell } from "../module/core/notifications/NotificationBell";
import { ThemeToggle } from "./ThemeToggle";

export interface NavbarProps {
  user: IAuthUser;
  onOpenSidebar: () => void;
}

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/my-profile", title: "My Profile" },
  { prefix: "/change-password", title: "Change Password" },
  { prefix: "/admin/users", title: "Users & Access" },
  { prefix: "/admin/dashboard/users", title: "Users & Access" },
  { prefix: "/admin/admins", title: "Users & Access" },
  { prefix: "/admin/dashboard/admins", title: "Users & Access" },
  { prefix: "/admin/roles", title: "Users & Access" },
  { prefix: "/admin/settings", title: "System & Settings" },
  { prefix: "/admin/dashboard/settings", title: "System & Settings" },
  { prefix: "/admin/notifications", title: "System & Settings" },
  { prefix: "/admin/system", title: "System & Settings" },
  { prefix: "/admin/activity-logs", title: "System & Settings" },
  { prefix: "/admin/dashboard/audit-logs", title: "System & Settings" },
];

export function Navbar({ user, onOpenSidebar }: NavbarProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const pageTitle = useMemo(() => {
    const matchedRoute = ROUTE_TITLES.find(
      (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)
    );
    if (matchedRoute) return matchedRoute.title;

    const sections = getNavItemsByRole(user.role);
    for (const section of sections) {
      for (const item of section.items) {
        if (
          item.href !== "/" &&
          (pathname === item.href || pathname.startsWith(`${item.href}/`))
        ) {
          return item.title;
        }
      }
    }
    return "Dashboard";
  }, [pathname, user.role]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await logoutAction();
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 dark:border-slate-800 dark:bg-slate-950/95">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>

        <h1 className="text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100">
          {pageTitle}
        </h1>
      </div>

      <div className="flex items-center gap-2.5">
        <NotificationBell />
        <ThemeToggle />

        {/* User Dropdown */}
        <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--color-primary)" }}
          >
            {getInitials(user.name || user.email || "U")}
          </span>

          <div className="hidden text-xs sm:block">
            <p className="max-w-[140px] truncate font-semibold text-slate-800 dark:text-slate-100">
              {user.name || "Account"}
            </p>
            <p className="max-w-[140px] truncate text-[11px] text-slate-500 dark:text-slate-400">
              {user.email}
            </p>
          </div>

          <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="border-b border-slate-100 px-3.5 py-2 sm:hidden dark:border-slate-800">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {user.name || "Account"}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>

            <Link
              href="/my-profile"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <UserIcon className="h-4 w-4 text-slate-400" />
              My Profile
            </Link>

            <Link
              href="/change-password"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <KeyRound className="h-4 w-4 text-slate-400" />
              Change Password
            </Link>

            {siteConfig.features.enablePublicLanding && (
              <Link
                href="/"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Globe className="h-4 w-4 text-slate-400" />
                View Site
              </Link>
            )}

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            <button
              type="button"
              role="menuitem"
              disabled={isLoggingOut}
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-4 w-4" />
              {isLoggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        )}
        </div>
      </div>
    </header>
  );
}

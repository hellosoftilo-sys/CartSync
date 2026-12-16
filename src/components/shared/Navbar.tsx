"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  MonitorSmartphone,
  PackagePlus,
  Plus,
  Receipt,
  Store,
  User as UserIcon,
  Wallet,
} from "lucide-react";
import { getNavItemsByRole } from "../../config/navigation.config";
import { siteConfig } from "../../config/site.config";
import { useBranch } from "../../context/BranchContext";
import { usePermission } from "./PermissionProvider";
import { getInitials } from "../../lib/formatters";
import { logoutAction } from "../../services/core/auth.service";
import type { IAuthUser } from "../../types/user";
import { NotificationBell } from "../module/core/notifications/NotificationBell";
import { ThemeToggle } from "./ThemeToggle";
import { BottomSheet } from "./BottomSheet";
import { PwaInstallPrompt } from "../PwaInstallPrompt";

export interface NavbarProps {
  user: IAuthUser;
  enablePosTerminal?: boolean;
  onOpenSidebar?: () => void;
}

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/dashboard/orders", title: "Orders" },
  { prefix: "/dashboard/customers", title: "Customers" },
  { prefix: "/dashboard/cash-register", title: "Cash & Expenses" },
  { prefix: "/dashboard/campaigns", title: "Campaigns" },
  { prefix: "/dashboard/products/new", title: "New Product" },
  { prefix: "/dashboard/products", title: "Products" },
  { prefix: "/dashboard/inventory", title: "Inventory" },
  { prefix: "/inventory/dead-stock", title: "Dead Stock" },
  { prefix: "/dashboard/branches", title: "Branches" },
  { prefix: "/dashboard", title: "Overview" },
  { prefix: "/admin/dashboard", title: "Overview" },
  { prefix: "/my-profile", title: "My Profile" },
  { prefix: "/change-password", title: "Change Password" },
  { prefix: "/admin/users", title: "Users & Access" },
  { prefix: "/admin/dashboard/users", title: "Users & Access" },
  { prefix: "/admin/admins", title: "Users & Access" },
  { prefix: "/admin/dashboard/admins", title: "Users & Access" },
  { prefix: "/admin/roles", title: "Users & Access" },
  { prefix: "/admin/settings", title: "Settings" },
  { prefix: "/admin/dashboard/settings", title: "Settings" },
  { prefix: "/admin/notifications", title: "Settings" },
  { prefix: "/admin/system", title: "Settings" },
  { prefix: "/admin/activity-logs", title: "Activity Logs" },
  { prefix: "/admin/dashboard/audit-logs", title: "Activity Logs" },
];

export function Navbar({
  user,
  enablePosTerminal = false,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { hasPermission } = usePermission();
  const canOperatePos = enablePosTerminal && hasPermission("pos.checkout");
  const canManageProducts = hasPermission("products.manage") || hasPermission("catalog.view");

  const [menuOpen, setMenuOpen] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const branchMenuRef = useRef<HTMLDivElement>(null);

  const {
    selectedBranchId,
    setSelectedBranchId,
    isBranchLocked,
    branches,
    selectedBranch,
    isLoadingBranches,
  } = useBranch();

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
    return "Overview";
  }, [pathname, user.role]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (
        branchMenuRef.current &&
        !branchMenuRef.current.contains(event.target as Node)
      ) {
        setBranchMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setBranchMenuOpen(false);
        setQuickAddOpen(false);
      }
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

  const branchLabel =
    isLoadingBranches && branches.length === 0
      ? "Loading..."
      : selectedBranch
        ? selectedBranch.name
        : "All Branches";

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3.5 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:h-16 lg:px-6 dark:border-slate-800 dark:bg-slate-950/95">
        {/* Left: Dynamic Page Title + Compact Branch Switcher Pill */}
        <div className="flex min-w-0 items-center gap-2 lg:gap-3">
          <h1 className="truncate text-base font-bold tracking-tight text-slate-900 lg:text-lg dark:text-slate-100">
            {pageTitle}
          </h1>

          {/* Compact Branch Pill (Mobile & Tablet) */}
          <div className="relative lg:hidden">
            <button
              type="button"
              disabled={isBranchLocked}
              onClick={() => setBranchMenuOpen(true)}
              className="inline-flex max-w-[135px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 active:scale-95 transition-transform disabled:opacity-70 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <Store className="h-3 w-3 shrink-0 text-[var(--color-primary)]" />
              <span className="truncate">{branchLabel}</span>
              {isBranchLocked ? (
                <Lock className="h-2.5 w-2.5 shrink-0 text-slate-400" />
              ) : (
                <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
              )}
            </button>
          </div>
        </div>

        {/* Right: Quick + Action, Storefront/POS (Desktop), Branch (Desktop), Bell, Avatar */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {/* Quick + Action Trigger (Mobile & Desktop) */}
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            aria-label="Quick add action"
            title="Quick Actions"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700 active:scale-95 transition-transform hover:bg-slate-200 lg:hidden dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Plus className="h-4.5 w-4.5" />
          </button>

          <Link
            href="/shop"
            target="_blank"
            rel="noopener noreferrer"
            title="Preview live public storefront"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:inline-flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Globe className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Storefront</span>
          </Link>

          {canOperatePos && (
            <Link
              href="/pos"
              className="hidden items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90 lg:inline-flex"
            >
              <MonitorSmartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open POS Terminal</span>
            </Link>
          )}

          {/* Desktop Global Branch Selector */}
          <div className="relative hidden lg:block" ref={branchMenuRef}>
            <button
              type="button"
              disabled={isBranchLocked}
              onClick={() => setBranchMenuOpen((prev) => !prev)}
              aria-expanded={branchMenuOpen}
              aria-haspopup="listbox"
              title={
                isBranchLocked
                  ? "Branch locked to your assigned location"
                  : "Switch active branch or warehouse"
              }
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-75 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Store
                className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
                aria-hidden="true"
              />
              <span className="max-w-[140px] truncate">
                {isLoadingBranches && branches.length === 0
                  ? "Loading..."
                  : selectedBranch
                    ? `${selectedBranch.name} (${selectedBranch.code})`
                    : "All Branches"}
              </span>
              {isBranchLocked ? (
                <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              ) : (
                <ChevronDown
                  className="h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
              )}
            </button>

            {branchMenuOpen && !isBranchLocked && (
              <div
                role="listbox"
                aria-label="Select branch"
                className="absolute right-0 mt-2 max-h-72 w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Active Location
                </div>
                <button
                  type="button"
                  role="option"
                  aria-selected={selectedBranchId === "ALL"}
                  onClick={() => {
                    setSelectedBranchId("ALL");
                    setBranchMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>All Branches</span>
                  {selectedBranchId === "ALL" && (
                    <Check className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  )}
                </button>

                {branches.length > 0 && (
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                )}

                {branches.map((branch) => {
                  const isSelected = selectedBranchId === branch.id;
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setSelectedBranchId(branch.id);
                        setBranchMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                          {branch.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {branch.code} • {branch.type}
                        </p>
                      </div>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <NotificationBell />

          <div className="hidden lg:block">
            <ThemeToggle />
          </div>

          {/* Account Avatar / User Dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Account menu"
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-white p-0.5 transition-colors hover:bg-slate-50 active:scale-95 lg:rounded-lg lg:px-2.5 lg:py-1.5 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--color-primary)" }}
              >
                {getInitials(user.name || user.email || "U")}
              </span>

              <div className="hidden text-left text-xs lg:block">
                <p className="max-w-[140px] truncate font-semibold text-slate-800 dark:text-slate-100">
                  {user.name || "Account"}
                </p>
                <p className="max-w-[140px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user.email}
                </p>
              </div>

              <ChevronDown
                className="hidden h-4 w-4 text-slate-400 lg:block"
                aria-hidden="true"
              />
            </button>

            {/* Desktop User Dropdown */}
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 hidden w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg lg:block dark:border-slate-800 dark:bg-slate-900"
              >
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

      {/* Mobile Branch Switcher Bottom Sheet */}
      {branchMenuOpen && !isBranchLocked && (
        <div className="lg:hidden">
          <BottomSheet
            open={branchMenuOpen}
            onClose={() => setBranchMenuOpen(false)}
            title="Switch Active Location"
            subtitle="Filter KPIs, stock & orders by showroom"
            desktopModal={false}
          >
            <div className="space-y-2 pb-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedBranchId("ALL");
                  setBranchMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3.5 text-left active:scale-[0.98] transition-transform ${
                  selectedBranchId === "ALL"
                    ? "border-[var(--color-primary)] bg-blue-50/60 dark:bg-blue-950/30"
                    : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    All Branches
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Combined view across every showroom & warehouse
                  </p>
                </div>
                {selectedBranchId === "ALL" && (
                  <Check className="h-5 w-5 text-[var(--color-primary)]" />
                )}
              </button>

              {branches.map((branch) => {
                const isSelected = selectedBranchId === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => {
                      setSelectedBranchId(branch.id);
                      setBranchMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3.5 text-left active:scale-[0.98] transition-transform ${
                      isSelected
                        ? "border-[var(--color-primary)] bg-blue-50/60 dark:bg-blue-950/30"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {branch.name}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {branch.code} • {branch.type}
                      </p>
                    </div>
                    {isSelected && (
                      <Check className="h-5 w-5 shrink-0 text-[var(--color-primary)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </BottomSheet>
        </div>
      )}

      {/* Mobile Quick + Action Bottom Sheet */}
      <BottomSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        title="Quick Action"
        subtitle="Start a task in one tap"
      >
        <div className="grid grid-cols-2 gap-2.5 pb-2">
          {canManageProducts && (
            <button
              type="button"
              onClick={() => {
                setQuickAddOpen(false);
                router.push("/dashboard/products/new");
              }}
              className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-left active:scale-[0.98] transition-transform dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <PackagePlus className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Add Product
                </p>
                <p className="text-[11px] text-slate-500">New catalog item</p>
              </div>
            </button>
          )}

          {canOperatePos && (
            <button
              type="button"
              onClick={() => {
                setQuickAddOpen(false);
                router.push("/dashboard/cash-register");
              }}
              className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-left active:scale-[0.98] transition-transform dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Wallet className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  New Expense
                </p>
                <p className="text-[11px] text-slate-500">Cash & shift log</p>
              </div>
            </button>
          )}

          {canOperatePos && (
            <button
              type="button"
              onClick={() => {
                setQuickAddOpen(false);
                router.push("/pos");
              }}
              className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-left active:scale-[0.98] transition-transform dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <MonitorSmartphone className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Open POS
                </p>
                <p className="text-[11px] text-slate-500">Instant billing</p>
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setQuickAddOpen(false);
              router.push("/dashboard/orders");
            }}
            className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-left active:scale-[0.98] transition-transform dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <Receipt className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                View Orders
              </p>
              <p className="text-[11px] text-slate-500">Online & POS sales</p>
            </div>
          </button>
        </div>
      </BottomSheet>

      {/* Mobile Account Bottom Sheet */}
      {menuOpen && (
        <div className="lg:hidden">
          <BottomSheet
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            title={user.name || "Account"}
            subtitle={user.email}
            desktopModal={false}
          >
            <div className="space-y-3 pb-2">
              <PwaInstallPrompt variant="banner" />

              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Appearance
                </span>
                <ThemeToggle />
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <Link
                  href="/my-profile"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 text-sm font-medium text-slate-700 active:bg-slate-50 dark:border-slate-800 dark:text-slate-200"
                >
                  <UserIcon className="h-4.5 w-4.5 text-slate-400" />
                  My Profile
                </Link>
                <Link
                  href="/change-password"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-4 py-3.5 text-sm font-medium text-slate-700 active:bg-slate-50 dark:text-slate-200"
                >
                  <KeyRound className="h-4.5 w-4.5 text-slate-400" />
                  Change Password
                </Link>
              </div>

              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-semibold text-red-600 active:scale-[0.98] transition-transform disabled:opacity-50 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
              >
                <LogOut className="h-4 w-4" />
                {isLoggingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </BottomSheet>
        </div>
      )}
    </>
  );
}

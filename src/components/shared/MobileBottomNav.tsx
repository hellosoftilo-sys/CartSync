"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ExternalLink,
  Globe,
  Home,
  LayoutGrid,
  Megaphone,
  MonitorSmartphone,
  Package,
  Receipt,
  Settings,
  Store,
  UserCheck,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import { usePermission } from "./PermissionProvider";
import { BottomSheet } from "./BottomSheet";
import { PwaInstallPrompt } from "../PwaInstallPrompt";
import type { IAuthUser } from "../../types/user";
import { IUserRole } from "../../types/user";

export interface MobileBottomNavProps {
  user: IAuthUser;
  enablePosTerminal?: boolean;
}

interface MoreDrawerItem {
  title: string;
  subtitle: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
  permission?: string | string[];
  roles?: IUserRole[];
  external?: boolean;
}

const MORE_CATEGORIES: Array<{
  heading: string;
  items: MoreDrawerItem[];
}> = [
  {
    heading: "Daily Operations",
    items: [
      {
        title: "Customers & Due",
        subtitle: "Ledgers & collections",
        href: "/dashboard/customers",
        icon: UserCheck,
        colorClass: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400",
        permission: "customers.view",
      },
      {
        title: "Cash & Expenses",
        subtitle: "Shifts & petty cash",
        href: "/dashboard/cash-register",
        icon: Wallet,
        colorClass: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
        permission: "pos.checkout",
      },
      {
        title: "Inventory & Transfers",
        subtitle: "Stock across branches",
        href: "/dashboard/inventory",
        icon: Warehouse,
        colorClass: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400",
        permission: "inventory.view",
      },
      {
        title: "Dead Stock Alerts",
        subtitle: "Slow movers & markdowns",
        href: "/inventory/dead-stock",
        icon: AlertTriangle,
        colorClass: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
        permission: "inventory.view",
      },
    ],
  },
  {
    heading: "Growth & Channels",
    items: [
      {
        title: "Growth & Campaigns",
        subtitle: "WhatsApp & SMS offers",
        href: "/dashboard/campaigns",
        icon: Megaphone,
        colorClass: "bg-pink-50 text-pink-600 dark:bg-pink-950/60 dark:text-pink-400",
        permission: ["customers.view", "orders.view", "settings.manage"],
      },
      {
        title: "Branches & Warehouses",
        subtitle: "Showrooms & stock hubs",
        href: "/dashboard/branches",
        icon: Store,
        colorClass: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400",
        permission: "branches.manage",
      },
      {
        title: "Storefront Preview",
        subtitle: "Open live online shop",
        href: "/shop",
        icon: Globe,
        colorClass: "bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400",
        external: true,
      },
    ],
  },
  {
    heading: "Administration",
    items: [
      {
        title: "Users & Access",
        subtitle: "Staff roles & permissions",
        href: "/admin/users",
        icon: Users,
        colorClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        permission: ["users.manage", "roles.manage"],
        roles: [IUserRole.ADMIN, IUserRole.SUPER_ADMIN],
      },
      {
        title: "System & Settings",
        subtitle: "Store, channels & backups",
        href: "/admin/settings",
        icon: Settings,
        colorClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        permission: ["settings.manage", "system.manage"],
        roles: [IUserRole.ADMIN, IUserRole.SUPER_ADMIN],
      },
    ],
  },
];

export function MobileBottomNav({
  user,
  enablePosTerminal = true,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const { hasPermission } = usePermission();
  const [moreOpen, setMoreOpen] = useState(false);

  const canOperatePos = enablePosTerminal && hasPermission("pos.checkout");

  const filteredCategories = useMemo(() => {
    return MORE_CATEGORIES.map((category) => ({
      ...category,
      items: category.items.filter((item) => {
        if (item.roles && !item.roles.includes(user.role)) return false;
        if (!item.permission) return true;
        return Array.isArray(item.permission)
          ? item.permission.some((p) => hasPermission(p))
          : hasPermission(item.permission);
      }),
    })).filter((c) => c.items.length > 0);
  }, [hasPermission, user.role]);

  const isHomeActive =
    pathname === "/dashboard" || pathname === "/admin/dashboard";
  const isOrdersActive =
    pathname === "/dashboard/orders" ||
    pathname.startsWith("/dashboard/orders/");
  const isProductsActive =
    pathname === "/dashboard/products" ||
    pathname.startsWith("/dashboard/products/");
  const isMoreActive =
    moreOpen ||
    (!isHomeActive &&
      !isOrdersActive &&
      !isProductsActive &&
      !pathname.startsWith("/pos"));

  return (
    <>
      <nav
        aria-label="Mobile app navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-950/95"
      >
        <div className="grid h-16 grid-cols-5 items-center px-1">
          {/* 1. Home */}
          <Link
            href="/dashboard"
            prefetch={true}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium active:scale-95 transition-transform ${
              isHomeActive
                ? "text-[var(--color-primary)] font-semibold"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Home</span>
          </Link>

          {/* 2. Orders */}
          <Link
            href="/dashboard/orders"
            prefetch={true}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium active:scale-95 transition-transform ${
              isOrdersActive
                ? "text-[var(--color-primary)] font-semibold"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <Receipt className="h-5 w-5" />
            <span>Orders</span>
          </Link>

          {/* 3. POS (Prominent Elevated Center Pill) */}
          <div className="flex items-center justify-center">
            <Link
              href={canOperatePos ? "/pos" : "/dashboard/orders"}
              prefetch={true}
              aria-label="Open POS Terminal"
              className="-mt-5 flex h-13 w-14 flex-col items-center justify-center gap-0.5 rounded-2xl bg-[var(--color-primary)] text-white shadow-lg shadow-blue-600/30 ring-4 ring-white active:scale-95 transition-transform dark:ring-slate-950"
            >
              <MonitorSmartphone className="h-5 w-5" />
              <span className="text-[10px] font-bold tracking-wide">POS</span>
            </Link>
          </div>

          {/* 4. Products */}
          <Link
            href="/dashboard/products"
            prefetch={true}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium active:scale-95 transition-transform ${
              isProductsActive
                ? "text-[var(--color-primary)] font-semibold"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <Package className="h-5 w-5" />
            <span>Products</span>
          </Link>

          {/* 5. More */}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium active:scale-95 transition-transform ${
              isMoreActive
                ? "text-[var(--color-primary)] font-semibold"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <LayoutGrid className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Full-height Categorized Mobile App Drawer */}
      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="All Showroom Modules"
        subtitle="Navigate to any CartSync operation"
        fullHeightMobile={true}
        desktopModal={false}
      >
        <div className="space-y-5 pb-4">
          <PwaInstallPrompt variant="banner" />

          {filteredCategories.map((category) => (
            <div key={category.heading} className="space-y-2.5">
              <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {category.heading}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {category.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      target={item.external ? "_blank" : undefined}
                      rel={item.external ? "noopener noreferrer" : undefined}
                      onClick={() => setMoreOpen(false)}
                      className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 active:scale-[0.98] transition-transform ${
                        active
                          ? "border-[var(--color-primary)] bg-blue-50/50 dark:bg-blue-950/25"
                          : "border-slate-200/80 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.colorClass}`}
                        >
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        {item.external && (
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </BottomSheet>
    </>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Box,
  ChevronDown,
  CircleDot,
  Globe,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Mail,
  Megaphone,
  MonitorSmartphone,
  Package,
  Receipt,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Store,
  User,
  UserCheck,
  Users,
  Wallet,
  Warehouse,
  X,
  type LucideIcon,
} from "lucide-react";
import { getNavItemsByRole } from "../../config/navigation.config";
import { siteConfig } from "../../config/site.config";
import type { INavItems } from "../../types/NavItem";
import type { IAuthUser } from "../../types/user";
import { usePermission } from "./PermissionProvider";

const ICON_MAP: Record<string, LucideIcon> = {
  LayoutDashboard,
  User,
  KeyRound,
  Globe,
  Users,
  Shield,
  ShieldCheck,
  Settings,
  Activity,
  AlertTriangle,
  Box,
  HardDrive,
  Mail,
  Megaphone,
  MonitorSmartphone,
  Server,
  Package,
  Receipt,
  UserCheck,
  Wallet,
  Warehouse,
  Store,
};

const SIDEBAR_STORAGE_KEY = `${siteConfig.appSlug}_sidebar_sections`;
const SIDEBAR_STORAGE_EVENT = "sidebar-sections-change";
const EMPTY_SECTIONS: Record<string, boolean> = {};

let cachedRaw: string | null = null;
let cachedParsed: Record<string, boolean> = EMPTY_SECTIONS;

function getSectionsSnapshot(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    cachedParsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : EMPTY_SECTIONS;
    return cachedParsed;
  } catch {
    return EMPTY_SECTIONS;
  }
}

function getServerSectionsSnapshot(): Record<string, boolean> {
  return EMPTY_SECTIONS;
}

function subscribeSections(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(SIDEBAR_STORAGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(SIDEBAR_STORAGE_EVENT, handler);
  };
}

export interface SidebarProps {
  user: IAuthUser;
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ user, isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { hasPermission } = usePermission();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);
  const sections = useMemo(() => {
    return getNavItemsByRole(user.role)
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          if (!item.permission) return true;
          return Array.isArray(item.permission)
            ? item.permission.some((perm) => hasPermission(perm))
            : hasPermission(item.permission);
        }),
      }))
      .filter((section) => section.items.length > 0);
  }, [user.role, hasPermission]);

  const isActiveItem = useCallback(
    (item: INavItems): boolean => {
      if (item.matchPaths?.length) {
        return item.matchPaths.some(
          (p) => pathname === p || pathname.startsWith(`${p}/`)
        );
      }
      if (item.href === "/") return pathname === "/";
      return pathname === item.href || pathname.startsWith(`${item.href}/`);
    },
    [pathname]
  );

  const openSections = useSyncExternalStore(
    subscribeSections,
    getSectionsSnapshot,
    getServerSectionsSnapshot
  );

  const toggleSection = (title: string, currentOpen: boolean) => {
    const next = { ...openSections, [title]: !currentOpen };
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(SIDEBAR_STORAGE_EVENT));
    } catch {
      // Ignore storage quota / private mode errors
    }
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
        <Link
          href="/"
          onClick={onClose}
          className="flex items-center gap-2.5 font-bold tracking-tight text-slate-900 dark:text-white"
        >
          {siteConfig.logoMarkUrl || siteConfig.logoUrl ? (
            <Image
              src={siteConfig.logoMarkUrl || siteConfig.logoUrl}
              alt={siteConfig.appName}
              width={32}
              height={32}
              unoptimized
              className="h-8 w-8 shrink-0 rounded-lg object-contain"
            />
          ) : (
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white shadow-xs"
              style={{ backgroundColor: "var(--color-primary)" }}
            >
              {siteConfig.appName.slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="truncate text-base">{siteConfig.appName}</span>
        </Link>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav
        aria-label="Dashboard navigation"
        className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-3 py-4"
      >
        {sections.map((section) => {
          const autoExpand =
            section.title === "Administration" && pathname.startsWith("/admin");
          const isSectionOpen = section.collapsible
            ? autoExpand || (openSections[section.title] ?? section.defaultOpen ?? true)
            : true;

          return (
            <div key={section.title}>
              {section.collapsible ? (
                <button
                  type="button"
                  onClick={() => toggleSection(section.title, isSectionOpen)}
                  aria-expanded={isSectionOpen}
                  className="mb-1.5 flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 transition-colors hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      isSectionOpen ? "rotate-0" : "-rotate-90"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {section.title}
                </p>
              )}

              <div
                className={`grid transition-all duration-200 ease-in-out ${
                  isSectionOpen
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <ul className="space-y-1 overflow-hidden">
                  {section.items.map((item) => {
                    const Icon = ICON_MAP[item.icon] ?? CircleDot;
                    const active = isActiveItem(item);

                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          prefetch={true}
                          onClick={onClose}
                          aria-current={active ? "page" : undefined}
                          className={`group flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:min-h-0 ${
                            active
                              ? "bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100"
                          }`}
                        >
                          <span className="flex items-center gap-3 truncate">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                active
                                  ? "text-[var(--color-primary)]"
                                  : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300"
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.title}</span>
                          </span>

                          {item.badge !== undefined && (
                            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer Role Badge */}
      <div className="shrink-0 border-t border-slate-200 px-4 pt-3 pb-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <div className="flex items-center justify-between">
          <span className="truncate font-medium">{user.name || user.email}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {user.role.replace("_", " ")}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 lg:flex dark:border-slate-800">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 shadow-2xl dark:border-slate-800">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

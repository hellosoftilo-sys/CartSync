"use client";

import React, { useState } from "react";
import type { IAuthUser } from "../../types/user";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { MobileBottomNav } from "./MobileBottomNav";

export interface DashboardShellProps {
  user: IAuthUser;
  enablePosTerminal?: boolean;
  children: React.ReactNode;
}

export function DashboardShell({
  user,
  enablePosTerminal = false,
  children,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Sidebar
        user={user}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Navbar
          user={user}
          enablePosTerminal={enablePosTerminal}
          onOpenSidebar={() => setSidebarOpen(true)}
        />
        <main className="scrollbar-thin flex-1 overflow-y-auto overflow-x-hidden px-3.5 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-8">
          {children}
        </main>
        <MobileBottomNav
          user={user}
          enablePosTerminal={enablePosTerminal}
        />
      </div>
    </div>
  );
}

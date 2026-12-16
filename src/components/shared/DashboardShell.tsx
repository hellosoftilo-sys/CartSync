"use client";

import React, { useState } from "react";
import type { IAuthUser } from "../../types/user";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";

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
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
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
        <main className="scrollbar-thin flex-1 overflow-y-auto p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

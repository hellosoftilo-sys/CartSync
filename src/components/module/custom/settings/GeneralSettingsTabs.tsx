"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Cloud,
  SlidersHorizontal,
  Sparkles,
  Store,
  type LucideIcon,
} from "lucide-react";

export type GeneralSettingsTabId =
  | "identity"
  | "channels"
  | "dead-stock"
  | "storage"
  | "ai-studio";

interface TabDefinition {
  id: GeneralSettingsTabId;
  label: string;
  icon: LucideIcon;
}

const GENERAL_SETTINGS_TABS: TabDefinition[] = [
  {
    id: "identity",
    label: "Identity & Flags",
    icon: SlidersHorizontal,
  },
  {
    id: "channels",
    label: "Sales Channels",
    icon: Store,
  },
  {
    id: "dead-stock",
    label: "Dead-Stock Alerts",
    icon: AlertTriangle,
  },
  {
    id: "storage",
    label: "Storage & CDN",
    icon: Cloud,
  },
  {
    id: "ai-studio",
    label: "AI Studio",
    icon: Sparkles,
  },
];

export interface GeneralSettingsTabsProps {
  identitySection: React.ReactNode;
  channelsSection: React.ReactNode;
  deadStockSection: React.ReactNode;
  storageSection: React.ReactNode;
  aiStudioSection: React.ReactNode;
}

export function GeneralSettingsTabs({
  identitySection,
  channelsSection,
  deadStockSection,
  storageSection,
  aiStudioSection,
}: GeneralSettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<GeneralSettingsTabId>("identity");

  const panels: Record<GeneralSettingsTabId, React.ReactNode> = {
    identity: identitySection,
    channels: channelsSection,
    "dead-stock": deadStockSection,
    storage: storageSection,
    "ai-studio": aiStudioSection,
  };

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="General settings sections"
        className="no-scrollbar -mx-3.5 flex items-center gap-1.5 overflow-x-auto px-3.5 py-0.5 sm:mx-0 sm:inline-flex sm:max-w-full sm:flex-wrap sm:gap-1 sm:rounded-xl sm:border sm:border-border sm:bg-surface sm:p-1 sm:shadow-xs"
      >
        {GENERAL_SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-colors active:scale-95 sm:rounded-lg sm:px-4 sm:text-sm sm:font-medium ${
                isActive
                  ? "bg-[var(--color-primary)] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-muted hover:text-foreground sm:border-0 sm:bg-transparent dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 sm:dark:bg-transparent"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel">{panels[activeTab]}</div>
    </div>
  );
}

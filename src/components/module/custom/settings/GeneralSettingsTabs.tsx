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
        className="scrollbar-thin flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1 shadow-xs sm:inline-flex"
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
              className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-[var(--color-primary)] text-white shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel">{panels[activeTab]}</div>
    </div>
  );
}

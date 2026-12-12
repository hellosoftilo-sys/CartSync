"use client";

import React, { useState } from "react";
import { FileCode2, ServerCog } from "lucide-react";
import type {
  IEmailTemplate,
  IMailConfig,
} from "../../../../types/notification.types";
import { EmailTemplatesManager } from "./EmailTemplatesManager";
import { MailConfigForm } from "./MailConfigForm";

export interface NotificationsAdminTabsProps {
  initialConfig: IMailConfig | null;
  initialTemplates: IEmailTemplate[];
}

type AdminTab = "smtp" | "templates";

export function NotificationsAdminTabs({
  initialConfig,
  initialTemplates,
}: NotificationsAdminTabsProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("smtp");

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Notifications and Email configuration"
        className="inline-flex rounded-xl border border-border bg-surface p-1 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "smtp"}
          onClick={() => setActiveTab("smtp")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "smtp"
              ? "bg-[var(--color-primary)] text-white shadow-xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <ServerCog className="h-4 w-4" />
          SMTP &amp; Delivery Settings
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "templates"}
          onClick={() => setActiveTab("templates")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "templates"
              ? "bg-[var(--color-primary)] text-white shadow-xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <FileCode2 className="h-4 w-4" />
          Event Templates &amp; Routing
        </button>
      </div>

      {activeTab === "smtp" ? (
        <MailConfigForm initialConfig={initialConfig} />
      ) : (
        <EmailTemplatesManager initialTemplates={initialTemplates} />
      )}
    </div>
  );
}

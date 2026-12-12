import React from "react";
import { redirect } from "next/navigation";
import { AdminTabsLayout } from "../../../../components/shared/AdminTabsLayout";
import { NotificationsAdminTabs } from "../../../../components/module/core/notifications/NotificationsAdminTabs";
import { SIGNIN_ROUTE } from "../../../../lib/auth-utils";
import { getSessionUser } from "../../../../services/core/auth.service";
import {
  getEmailTemplates,
  getMailConfig,
} from "../../../../services/core/notification.service";

// Authenticated admin route: requires per-request session and mail config before rendering.
export const instant = false;

export default async function AdminNotificationsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const [configRes, templatesRes] = await Promise.all([
    getMailConfig(),
    getEmailTemplates(),
  ]);

  const initialConfig =
    configRes.success && configRes.data ? configRes.data : null;
  const initialTemplates =
    templatesRes.success && Array.isArray(templatesRes.data)
      ? templatesRes.data
      : [];

  return (
    <AdminTabsLayout hub="system">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-foreground">
            Notifications &amp; Email
          </h2>
          <p className="text-sm text-muted-foreground">
            Configure outbound SMTP delivery, test email connectivity, and manage
            event templates with multi-recipient routing.
          </p>
        </div>

        <NotificationsAdminTabs
          initialConfig={initialConfig}
          initialTemplates={initialTemplates}
        />
      </div>
    </AdminTabsLayout>
  );
}

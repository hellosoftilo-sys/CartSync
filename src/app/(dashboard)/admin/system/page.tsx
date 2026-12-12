import React from "react";
import { redirect } from "next/navigation";
import { AdminTabsLayout } from "../../../../components/shared/AdminTabsLayout";
import { BackupManager } from "../../../../components/module/core/system/BackupManager";
import { SystemHealthCards } from "../../../../components/module/core/system/SystemHealthCards";
import { SIGNIN_ROUTE } from "../../../../lib/auth-utils";
import { getSessionUser } from "../../../../services/core/auth.service";
import {
  getBackups,
  getSystemHealth,
} from "../../../../services/core/system.service";

export default async function AdminSystemPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const [healthRes, backupsRes] = await Promise.all([
    getSystemHealth(),
    getBackups(),
  ]);

  const initialHealth =
    healthRes.success && healthRes.data ? healthRes.data : null;
  const initialBackups =
    backupsRes.success && Array.isArray(backupsRes.data)
      ? backupsRes.data
      : [];

  return (
    <AdminTabsLayout hub="system">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-foreground">
            System &amp; Backups
          </h2>
          <p className="text-sm text-muted-foreground">
            Monitor server memory, storage usage, and database health, and manage
            automated or manual database snapshots.
          </p>
        </div>

        <SystemHealthCards initialHealth={initialHealth} />
        <BackupManager initialBackups={initialBackups} />
      </div>
    </AdminTabsLayout>
  );
}

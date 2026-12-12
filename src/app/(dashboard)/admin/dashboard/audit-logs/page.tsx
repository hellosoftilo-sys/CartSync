import React from "react";
import { redirect } from "next/navigation";
import { AdminTabsLayout } from "../../../../../components/shared/AdminTabsLayout";
import { AuditLogsTable } from "../../../../../components/module/core/audit/AuditLogsTable";
import { SIGNIN_ROUTE } from "../../../../../lib/auth-utils";
import { getAuditLogs } from "../../../../../services/core/audit.service";
import { getSessionUser } from "../../../../../services/core/auth.service";

export default async function AdminAuditLogsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const logsRes = await getAuditLogs({ page: 1, limit: 15 });
  const initialLogs =
    logsRes.success && Array.isArray(logsRes.data) ? logsRes.data : [];
  const initialTotal = logsRes.meta?.total ?? initialLogs.length;

  return (
    <AdminTabsLayout hub="system">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Activity Logs
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Inspect state-changing actions, actors, IP addresses, and JSON payload
            diffs across the workspace.
          </p>
        </div>

        <AuditLogsTable
          initialLogs={initialLogs}
          initialTotal={initialTotal}
        />
      </div>
    </AdminTabsLayout>
  );
}

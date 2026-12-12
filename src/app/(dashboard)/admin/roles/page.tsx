import React from "react";
import { redirect } from "next/navigation";
import { AdminTabsLayout } from "../../../../components/shared/AdminTabsLayout";
import { RolesManager } from "../../../../components/module/core/rbac/RolesManager";
import { SIGNIN_ROUTE } from "../../../../lib/auth-utils";
import { getSessionUser } from "../../../../services/core/auth.service";
import {
  getAllPermissions,
  getRoles,
} from "../../../../services/core/rbac.service";

export default async function AdminRolesPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const [rolesRes, permissionsRes] = await Promise.all([
    getRoles(),
    getAllPermissions(),
  ]);

  const initialRoles =
    rolesRes.success && Array.isArray(rolesRes.data) ? rolesRes.data : [];
  const initialPermissions =
    permissionsRes.success && Array.isArray(permissionsRes.data)
      ? permissionsRes.data
      : [];

  return (
    <AdminTabsLayout hub="users">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Roles &amp; Permissions
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create custom roles and toggle auto-discovered module permissions.
          </p>
        </div>

        <RolesManager
          initialRoles={initialRoles}
          initialPermissions={initialPermissions}
        />
      </div>
    </AdminTabsLayout>
  );
}

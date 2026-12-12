import React from "react";
import { redirect } from "next/navigation";
import { AdminTabsLayout } from "../../../../../components/shared/AdminTabsLayout";
import { UserManagementTable } from "../../../../../components/module/core/users/UserManagementTable";
import { SIGNIN_ROUTE } from "../../../../../lib/auth-utils";
import { getSessionUser } from "../../../../../services/core/auth.service";
import { getUsersList } from "../../../../../services/core/user.service";

export default async function AdminUsersPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const usersRes = await getUsersList({ page: 1, limit: 10 });
  const initialUsers =
    usersRes.success && Array.isArray(usersRes.data) ? usersRes.data : [];
  const initialTotal = usersRes.meta?.total ?? initialUsers.length;

  return (
    <AdminTabsLayout hub="users">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            User Management
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            View accounts, assign roles, control access status, or invite new team
            members.
          </p>
        </div>

        <UserManagementTable
          currentUserId={user.id}
          currentUserRole={user.role}
          initialUsers={initialUsers}
          initialTotal={initialTotal}
        />
      </div>
    </AdminTabsLayout>
  );
}

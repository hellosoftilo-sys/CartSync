import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { DashboardShell } from "../../components/shared/DashboardShell";
import { PermissionProvider } from "../../components/shared/PermissionProvider";
import { BranchProvider } from "../../context/BranchContext";
import { SIGNIN_ROUTE } from "../../lib/auth-utils";
import { getSessionUser } from "../../services/core/auth.service";
import { getMyPermissions } from "../../services/core/rbac.service";
import { getBranchesAction } from "../../services/commerce/branch.service";
import { getChannelConfigAction } from "../../services/custom/channel.service";

async function AuthenticatedDashboard({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const [permissionsRes, branchesRes, channelRes] = await Promise.all([
    getMyPermissions(),
    getBranchesAction(),
    getChannelConfigAction(),
  ]);
  const enablePosTerminal =
    channelRes.success && channelRes.data
      ? Boolean(channelRes.data.enablePosTerminal)
      : true;
  const initialBranches =
    branchesRes.success && Array.isArray(branchesRes.data)
      ? branchesRes.data
      : [];
  const initialPermissions =
    permissionsRes.success && permissionsRes.data
      ? permissionsRes.data.effectivePermissions ?? []
      : [];
  const initialIsSuperAdmin =
    permissionsRes.success && permissionsRes.data
      ? Boolean(permissionsRes.data.isSuperAdmin)
      : false;

  return (
    <PermissionProvider
      user={user}
      initialPermissions={initialPermissions}
      initialIsSuperAdmin={initialIsSuperAdmin}
    >
      <BranchProvider user={user} initialBranches={initialBranches}>
        <DashboardShell user={user} enablePosTerminal={enablePosTerminal}>
          {children}
        </DashboardShell>
      </BranchProvider>
    </PermissionProvider>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950">
          Loading workspace...
        </div>
      }
    >
      <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
    </Suspense>
  );
}

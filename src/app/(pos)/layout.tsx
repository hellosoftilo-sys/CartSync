import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { PermissionProvider } from "../../components/shared/PermissionProvider";
import { BranchProvider } from "../../context/BranchContext";
import { SIGNIN_ROUTE } from "../../lib/auth-utils";
import { getSessionUser } from "../../services/core/auth.service";
import { getMyPermissions } from "../../services/core/rbac.service";
import { getBranchesAction } from "../../services/commerce/branch.service";

async function PosSessionWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const [permissionsRes, branchesRes] = await Promise.all([
    getMyPermissions(),
    getBranchesAction(),
  ]);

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
        {children}
      </BranchProvider>
    </PermissionProvider>
  );
}

export default function PosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
          Loading POS Counter Terminal...
        </div>
      }
    >
      <PosSessionWrapper>{children}</PosSessionWrapper>
    </Suspense>
  );
}

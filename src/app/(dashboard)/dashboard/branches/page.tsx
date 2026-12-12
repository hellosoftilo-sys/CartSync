import React, { Suspense } from "react";
import { BranchesManager } from "../../../../components/module/custom/branches/BranchesManager";
import { getBranchesAction } from "../../../../services/commerce/branch.service";

async function BranchesLoader() {
  const res = await getBranchesAction();
  const branches = res.success && Array.isArray(res.data) ? res.data : [];
  return <BranchesManager initialBranches={branches} />;
}

export default function BranchesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <BranchesLoader />
    </Suspense>
  );
}

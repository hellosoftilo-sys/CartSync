import React, { Suspense } from "react";
import { DeadStockReport } from "../../../../components/module/custom/inventory/DeadStockReport";
import { getBranchesAction } from "../../../../services/commerce/branch.service";
import { getCategoriesAction } from "../../../../services/commerce/catalog.service";
import { getDeadStockAction } from "../../../../services/commerce/dead-stock.service";
import { getStoreSettingsAction } from "../../../../services/custom/settings.service";

async function DeadStockLoader() {
  const [settingsRes, categoriesRes, branchesRes] = await Promise.all([
    getStoreSettingsAction(),
    getCategoriesAction(),
    getBranchesAction(),
  ]);

  const initialDays = settingsRes.data?.deadStockAlertDays ?? 60;
  const categories =
    categoriesRes.success && Array.isArray(categoriesRes.data)
      ? categoriesRes.data
      : [];
  const branches =
    branchesRes.success && Array.isArray(branchesRes.data)
      ? branchesRes.data
      : [];

  const deadStockRes = await getDeadStockAction({
    days: initialDays,
    scope: "VARIANT",
    page: 1,
    limit: 20,
  });

  const initialData = deadStockRes.data ?? {
    summary: {
      thresholdDays: initialDays,
      totalUnsoldItems: 0,
      totalBlockedUnits: 0,
      totalBlockedCapital: 0,
      potentialRetailValue: 0,
    },
    items: [],
    meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
  };

  return (
    <DeadStockReport
      initialData={initialData}
      initialDays={initialDays}
      categories={categories}
      initialBranches={branches}
      loadError={!deadStockRes.success ? deadStockRes.message : null}
    />
  );
}

export default function DeadStockPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-7 w-72 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-56 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="flex gap-2">
              <div className="h-9 w-32 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
          <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        </div>
      }
    >
      <DeadStockLoader />
    </Suspense>
  );
}

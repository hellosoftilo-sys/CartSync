import React, { Suspense } from "react";
import { CashRegisterManager } from "../../../../components/module/custom/cash-register/CashRegisterManager";
import { getShiftHistory } from "../../../../services/cash-shifts.service";

async function CashRegisterLoader() {
  const res = await getShiftHistory({ page: 1, limit: 15 });
  const initialHistory = res.success && Array.isArray(res.data) ? res.data : [];
  return <CashRegisterManager initialHistory={initialHistory} />;
}

export default function CashRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-40 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <CashRegisterLoader />
    </Suspense>
  );
}

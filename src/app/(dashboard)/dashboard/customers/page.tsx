import React, { Suspense } from "react";
import { CustomersManager } from "../../../../components/module/custom/customers/CustomersManager";
import { getCustomersAction } from "../../../../services/commerce/customer.service";

async function CustomersLoader() {
  const res = await getCustomersAction();
  const customers = res.success && Array.isArray(res.data) ? res.data : [];
  return <CustomersManager initialCustomers={customers} />;
}

export default function CustomersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <CustomersLoader />
    </Suspense>
  );
}

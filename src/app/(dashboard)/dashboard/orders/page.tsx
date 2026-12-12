import React, { Suspense } from "react";
import { OrdersTable } from "../../../../components/module/custom/orders/OrdersTable";
import { getOrdersAction } from "../../../../services/commerce/order.service";

async function OrdersLoader() {
  const res = await getOrdersAction();
  const orders = res.success && Array.isArray(res.data) ? res.data : [];
  return <OrdersTable initialOrders={orders} />;
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <OrdersLoader />
    </Suspense>
  );
}

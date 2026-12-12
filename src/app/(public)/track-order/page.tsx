import React, { Suspense } from "react";
import { TrackOrderView } from "../../../components/module/custom/storefront/TrackOrderView";
import { getOrderByInvoiceAction } from "../../../services/commerce/order.service";

async function TrackOrderLoader({
  searchParams,
}: {
  searchParams: Promise<{ invoice?: string }>;
}) {
  const { invoice } = await searchParams;
  if (!invoice) {
    return <TrackOrderView />;
  }
  const res = await getOrderByInvoiceAction(invoice);
  return (
    <TrackOrderView
      initialInvoice={invoice}
      initialOrder={res.success ? res.data ?? null : null}
    />
  );
}

export default function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ invoice?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950">
          Loading order tracker...
        </div>
      }
    >
      <TrackOrderLoader searchParams={searchParams} />
    </Suspense>
  );
}

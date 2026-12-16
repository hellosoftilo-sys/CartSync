import React, { Suspense } from "react";
import { ReceiptView } from "../../../../../components/module/custom/pos/ReceiptView";

async function PosReceiptLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ReceiptView orderId={id} />;
}

export default function PosReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-100 text-xs font-medium text-slate-600 dark:bg-slate-950 dark:text-slate-300">
          Loading thermal receipt...
        </div>
      }
    >
      <PosReceiptLoader params={params} />
    </Suspense>
  );
}

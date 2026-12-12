import React, { Suspense } from "react";
import { InventoryManager } from "../../../../components/module/custom/inventory/InventoryManager";
import { getProductsAction } from "../../../../services/commerce/catalog.service";
import { getInventoryAction } from "../../../../services/commerce/inventory.service";
import { getTransfersAction } from "../../../../services/commerce/transfer.service";

async function InventoryLoader() {
  const [invRes, trRes, prodRes] = await Promise.all([
    getInventoryAction(),
    getTransfersAction(),
    getProductsAction(),
  ]);

  const inventory =
    invRes.success && Array.isArray(invRes.data) ? invRes.data : [];
  const transfers =
    trRes.success && Array.isArray(trRes.data) ? trRes.data : [];
  const products =
    prodRes.success && Array.isArray(prodRes.data) ? prodRes.data : [];

  return (
    <InventoryManager
      initialInventory={inventory}
      initialTransfers={transfers}
      initialProducts={products}
    />
  );
}

export default function InventoryPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <InventoryLoader />
    </Suspense>
  );
}

import React, { Suspense } from "react";
import { ProductsTable } from "../../../../components/module/custom/products/ProductsTable";
import { getProductsAction } from "../../../../services/commerce/catalog.service";
import { getInventoryAction } from "../../../../services/commerce/inventory.service";

async function ProductsLoader() {
  const [prodRes, invRes] = await Promise.all([
    getProductsAction(),
    getInventoryAction({ limit: 500 }),
  ]);
  const products =
    prodRes.success && Array.isArray(prodRes.data) ? prodRes.data : [];
  const inventory =
    invRes.success && Array.isArray(invRes.data) ? invRes.data : [];

  return (
    <ProductsTable initialProducts={products} initialInventory={inventory} />
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <ProductsLoader />
    </Suspense>
  );
}

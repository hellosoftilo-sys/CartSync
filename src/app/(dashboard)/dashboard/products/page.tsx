import React, { Suspense } from "react";
import { ProductsTable } from "../../../../components/module/custom/products/ProductsTable";
import { getProductsAction } from "../../../../services/custom/product.service";

async function ProductsLoader() {
  const res = await getProductsAction();
  const products = res.success && Array.isArray(res.data) ? res.data : [];
  return <ProductsTable initialProducts={products} />;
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

import React, { Suspense } from "react";
import { ProductForm } from "../../../../../components/module/custom/products/ProductForm";
import {
  getBrandsAction,
  getCategoriesAction,
} from "../../../../../services/commerce/catalog.service";

async function NewProductLoader() {
  const [catRes, brandRes] = await Promise.all([
    getCategoriesAction(),
    getBrandsAction(),
  ]);
  const categories =
    catRes.success && Array.isArray(catRes.data) ? catRes.data : [];
  const brands =
    brandRes.success && Array.isArray(brandRes.data) ? brandRes.data : [];

  return (
    <ProductForm initialCategories={categories} initialBrands={brands} />
  );
}

export default function NewProductPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <NewProductLoader />
    </Suspense>
  );
}

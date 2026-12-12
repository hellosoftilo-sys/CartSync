import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { ProductForm } from "../../../../../../components/module/custom/products/ProductForm";
import {
  getBrandsAction,
  getCategoriesAction,
  getProductByIdAction,
} from "../../../../../../services/commerce/catalog.service";

async function EditProductLoader({ id }: { id: string }) {
  const [prodRes, catRes, brandRes] = await Promise.all([
    getProductByIdAction(id),
    getCategoriesAction(),
    getBrandsAction(),
  ]);
  if (!prodRes.success || !prodRes.data) {
    notFound();
  }
  const categories =
    catRes.success && Array.isArray(catRes.data) ? catRes.data : [];
  const brands =
    brandRes.success && Array.isArray(brandRes.data) ? brandRes.data : [];

  return (
    <ProductForm
      initialProduct={prodRes.data}
      initialCategories={categories}
      initialBrands={brands}
    />
  );
}

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-80 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      }
    >
      <EditProductLoader id={id} />
    </Suspense>
  );
}

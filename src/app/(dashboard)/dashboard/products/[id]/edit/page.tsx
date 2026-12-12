import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { ProductForm } from "../../../../../../components/module/custom/products/ProductForm";
import { getProductByIdAction } from "../../../../../../services/custom/product.service";

async function EditProductLoader({ id }: { id: string }) {
  const res = await getProductByIdAction(id);
  if (!res.success || !res.data) {
    notFound();
  }
  return <ProductForm initialProduct={res.data} />;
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

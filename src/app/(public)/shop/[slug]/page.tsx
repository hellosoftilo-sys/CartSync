import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { StorefrontProductDetail } from "../../../../components/module/custom/storefront/StorefrontProductDetail";
import { getStorefrontProductsAction } from "../../../../services/commerce/storefront.service";

async function ProductDetailLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const res = await getStorefrontProductsAction();
  const products = res.success && Array.isArray(res.data) ? res.data : [];
  const decoded = decodeURIComponent(slug);
  const product = products.find(
    (p) => p.slug === decoded || p.id === decoded
  );

  if (!product) {
    notFound();
  }

  return <StorefrontProductDetail product={product} />;
}

export default function StorefrontProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950">
          Loading garment...
        </div>
      }
    >
      <ProductDetailLoader params={params} />
    </Suspense>
  );
}

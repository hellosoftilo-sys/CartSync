import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { StorefrontProductDetail } from "../../../../components/module/custom/storefront/StorefrontProductDetail";
import { getProductTotalStock } from "../../../../lib/storefront-stock";
import {
  getStorefrontHomeAction,
  getStorefrontProductsAction,
} from "../../../../services/commerce/storefront.service";

async function ProductDetailLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, productsRes, homeRes] = await Promise.all([
    params,
    getStorefrontProductsAction(),
    getStorefrontHomeAction(),
  ]);

  const products =
    productsRes.success && Array.isArray(productsRes.data)
      ? productsRes.data
      : [];
  const decoded = decodeURIComponent(slug);
  const product = products.find(
    (p) => p.slug === decoded || p.id === decoded
  );

  if (!product) {
    notFound();
  }

  const inStockOthers = products.filter(
    (p) => p.id !== product.id && getProductTotalStock(p) > 0
  );
  const sameCategory = inStockOthers.filter(
    (p) => p.categoryId === product.categoryId
  );
  const others = inStockOthers.filter(
    (p) => p.categoryId !== product.categoryId
  );
  const relatedProducts = [...sameCategory, ...others].slice(0, 4);

  return (
    <StorefrontProductDetail
      product={product}
      relatedProducts={relatedProducts}
      categories={homeRes.data?.categories ?? []}
      brandName={homeRes.data?.brandName}
      tagline={homeRes.data?.tagline}
    />
  );
}

export default function StorefrontProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0B0C] text-sm tracking-widest uppercase text-[#9A958E]">
          Loading garment...
        </div>
      }
    >
      <ProductDetailLoader params={params} />
    </Suspense>
  );
}

import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { StorefrontCatalog } from "../../components/module/custom/storefront/StorefrontCatalog";
import { SIGNIN_ROUTE } from "../../lib/auth-utils";
import { getChannelConfigAction } from "../../services/custom/channel.service";
import {
  getStorefrontHomeAction,
  getStorefrontProductsAction,
} from "../../services/commerce/storefront.service";

async function DynamicStorefront({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; category?: string }>;
}) {
  const [resolvedParams, channelRes, homeRes, productsRes] = await Promise.all([
    searchParams ?? Promise.resolve({} as { q?: string; category?: string }),
    getChannelConfigAction(),
    getStorefrontHomeAction(),
    getStorefrontProductsAction(),
  ]);

  const channelConfig =
    channelRes.success && channelRes.data
      ? channelRes.data
      : { enableStorefront: true, enablePosTerminal: true };

  if (channelConfig.enableStorefront === false) {
    redirect(SIGNIN_ROUTE);
  }

  const products =
    productsRes.success && Array.isArray(productsRes.data)
      ? productsRes.data
      : [];
  const categories = homeRes.data?.categories ?? [];
  const brands = homeRes.data?.brands ?? [];

  return (
    <StorefrontCatalog
      products={products}
      categories={categories}
      brands={brands}
      enablePosTerminal={channelConfig.enablePosTerminal}
      brandName={homeRes.data?.brandName}
      tagline={homeRes.data?.tagline}
      initialSearch={resolvedParams.q ?? ""}
      initialCategoryId={resolvedParams.category ?? "ALL"}
    />
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; category?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0B0C] text-sm tracking-widest uppercase text-[#9A958E]">
          Loading storefront...
        </div>
      }
    >
      <DynamicStorefront searchParams={searchParams} />
    </Suspense>
  );
}

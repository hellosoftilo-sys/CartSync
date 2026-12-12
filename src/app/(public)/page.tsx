import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { StorefrontCatalog } from "../../components/module/custom/storefront/StorefrontCatalog";
import { SIGNIN_ROUTE } from "../../lib/auth-utils";
import { getChannelConfigAction } from "../../services/custom/channel.service";
import {
  getStorefrontBrandsAction,
  getStorefrontCategoriesAction,
  getStorefrontProductsAction,
} from "../../services/commerce/storefront.service";

async function DynamicStorefront() {
  const channelRes = await getChannelConfigAction();
  const channelConfig =
    channelRes.success && channelRes.data
      ? channelRes.data
      : { enableStorefront: true, enablePosTerminal: true };

  if (channelConfig.enableStorefront === false) {
    redirect(SIGNIN_ROUTE);
  }

  const [productsRes, categoriesRes, brandsRes] = await Promise.all([
    getStorefrontProductsAction(),
    getStorefrontCategoriesAction(),
    getStorefrontBrandsAction(),
  ]);

  const products =
    productsRes.success && Array.isArray(productsRes.data)
      ? productsRes.data
      : [];
  const categories =
    categoriesRes.success && Array.isArray(categoriesRes.data)
      ? categoriesRes.data
      : [];
  const brands =
    brandsRes.success && Array.isArray(brandsRes.data) ? brandsRes.data : [];

  return (
    <StorefrontCatalog
      products={products}
      categories={categories}
      brands={brands}
      enablePosTerminal={channelConfig.enablePosTerminal}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950">
          Loading storefront...
        </div>
      }
    >
      <DynamicStorefront />
    </Suspense>
  );
}

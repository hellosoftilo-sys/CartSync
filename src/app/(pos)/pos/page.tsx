import React, { Suspense } from "react";
import Link from "next/link";
import { PosTerminal } from "../../../components/module/custom/pos/PosTerminal";
import { getChannelConfigAction } from "../../../services/custom/channel.service";
import { getProductsAction } from "../../../services/commerce/catalog.service";

async function PosLoader() {
  const [channelRes, productsRes] = await Promise.all([
    getChannelConfigAction(),
    getProductsAction(),
  ]);

  const enablePosTerminal =
    channelRes.success && channelRes.data
      ? Boolean(channelRes.data.enablePosTerminal)
      : true;

  if (!enablePosTerminal) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-slate-950 px-4 text-center text-slate-100">
        <h1 className="text-xl font-bold">Counter POS Terminal is Disabled</h1>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Enable the Counter POS Terminal channel in System Settings to use the
          POS counter.
        </p>
        <Link
          href="/admin/settings"
          className="mt-5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white"
        >
          Go to System Settings
        </Link>
      </div>
    );
  }

  const products =
    productsRes.success && Array.isArray(productsRes.data)
      ? productsRes.data
      : [];

  return <PosTerminal initialProducts={products} />;
}

export default function PosPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
          Loading POS catalog...
        </div>
      }
    >
      <PosLoader />
    </Suspense>
  );
}

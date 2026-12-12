"use server";

import { revalidatePath } from "next/cache";
import { connection } from "next/server";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export interface IChannelConfig {
  enableStorefront: boolean;
  enablePosTerminal: boolean;
  updatedAt?: string;
}

export interface IStorefrontVariant {
  id: string;
  sku?: string;
  barcode?: string;
  size?: string | null;
  color?: string | null;
  sellingPrice: number;
  discountPrice?: number | null;
  availableStock?: number;
}

export interface IStorefrontProduct {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  brand?: string | null;
  imageUrl?: string | null;
  sellingPrice?: number;
  discountPrice?: number | null;
  totalStock?: number;
  variants?: IStorefrontVariant[];
}

export const getChannelConfigAction = async (): Promise<
  IApiResponse<IChannelConfig>
> => {
  await connection();
  const res = await serverFetch.get("/channel-config");
  return parseApiResponse<IChannelConfig>(res);
};

export const updateChannelConfigAction = async (
  payload: Partial<Pick<IChannelConfig, "enableStorefront" | "enablePosTerminal">>
): Promise<IApiResponse<IChannelConfig>> => {
  const res = await serverFetch.patch("/channel-config", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<IChannelConfig>(res);
  if (parsed.success) {
    revalidatePath("/");
    revalidatePath("/admin/settings");
  }
  return parsed;
};

export const getStorefrontProductsAction = async (params?: {
  search?: string;
  category?: string;
}): Promise<IApiResponse<IStorefrontProduct[]>> => {
  await connection();
  const query = new URLSearchParams();
  if (params?.search) query.set("search", params.search);
  if (params?.category) query.set("category", params.category);
  const qs = query.toString();
  const res = await serverFetch.get(
    `/storefront/products${qs ? `?${qs}` : ""}`
  );
  return parseApiResponse<IStorefrontProduct[]>(res);
};

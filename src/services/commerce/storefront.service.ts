"use server";

import { connection } from "next/server";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";
import type { IBrand, ICategory, IProduct } from "./catalog.service";

export interface IOnlineAvailability {
  variantId: string;
  availableStock: number;
  inStock: boolean;
}

export const getStorefrontProductsAction = async (params?: {
  search?: string;
  categoryId?: string;
  brandId?: string;
}): Promise<IApiResponse<IProduct[]>> => {
  await connection();
  const query = new URLSearchParams();
  if (params?.search) query.set("search", params.search);
  if (params?.categoryId) query.set("categoryId", params.categoryId);
  if (params?.brandId) query.set("brandId", params.brandId);
  const qs = query.toString();
  const res = await serverFetch.get(
    `/catalog/storefront/products${qs ? `?${qs}` : ""}`
  );
  return parseApiResponse<IProduct[]>(res);
};

export const getStorefrontCategoriesAction = async (): Promise<
  IApiResponse<ICategory[]>
> => {
  await connection();
  const res = await serverFetch.get("/catalog/storefront/categories");
  return parseApiResponse<ICategory[]>(res);
};

export const getStorefrontBrandsAction = async (): Promise<
  IApiResponse<IBrand[]>
> => {
  await connection();
  const res = await serverFetch.get("/catalog/storefront/brands");
  return parseApiResponse<IBrand[]>(res);
};

export const getOnlineAvailabilityAction = async (
  variantId: string
): Promise<IApiResponse<IOnlineAvailability>> => {
  const res = await serverFetch.get(
    `/inventory/online-availability/${encodeURIComponent(variantId)}`
  );
  return parseApiResponse<IOnlineAvailability>(res);
};

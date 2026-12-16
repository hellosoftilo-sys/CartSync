"use server";

import { connection } from "next/server";
import { siteConfig } from "../../config/site.config";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";
import type { IBrand, ICategory, IProduct } from "./catalog.service";

export interface IOnlineAvailability {
  variantId: string;
  availableStock: number;
  inStock: boolean;
}

export interface IStorefrontHomeData {
  brandName: string;
  tagline: string;
  logoUrl?: string | null;
  categories: ICategory[];
  brands: IBrand[];
  featuredProducts: IProduct[];
}

export const getStorefrontHomeAction = async (): Promise<
  IApiResponse<IStorefrontHomeData>
> => {
  await connection();
  try {
    const res = await serverFetch.get("/storefront/home");
    if (res.ok) {
      const parsed = await parseApiResponse<Partial<IStorefrontHomeData>>(res);
      if (parsed.success && parsed.data) {
        return {
          success: true,
          message: parsed.message,
          data: {
            brandName: parsed.data.brandName || siteConfig.appName,
            tagline: parsed.data.tagline || siteConfig.tagline,
            logoUrl: parsed.data.logoUrl ?? siteConfig.logoUrl,
            categories: Array.isArray(parsed.data.categories)
              ? parsed.data.categories
              : [],
            brands: Array.isArray(parsed.data.brands) ? parsed.data.brands : [],
            featuredProducts: Array.isArray(parsed.data.featuredProducts)
              ? parsed.data.featuredProducts
              : [],
          },
        };
      }
    }
  } catch {
    // Fallback to catalog storefront endpoints when /storefront/home is not exposed
  }

  const [categoriesRes, brandsRes] = await Promise.all([
    getStorefrontCategoriesAction(),
    getStorefrontBrandsAction(),
  ]);

  return {
    success: true,
    message: "Storefront home data loaded",
    data: {
      brandName: siteConfig.appName,
      tagline: siteConfig.tagline,
      logoUrl: siteConfig.logoUrl,
      categories:
        categoriesRes.success && Array.isArray(categoriesRes.data)
          ? categoriesRes.data
          : [],
      brands:
        brandsRes.success && Array.isArray(brandsRes.data) ? brandsRes.data : [],
      featuredProducts: [],
    },
  };
};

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

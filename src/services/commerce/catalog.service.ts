"use server";

import { revalidatePath } from "next/cache";
import { cleanPayload } from "../../lib/payload-utils";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export interface ICategory {
  id: string;
  name: string;
  slug?: string;
  parentId?: string | null;
  isActive?: boolean;
}

export interface IBrand {
  id: string;
  name: string;
  slug?: string;
  isActive?: boolean;
}

export interface IVariantBranchStock {
  branchId: string;
  branchName?: string;
  branchCode?: string;
  stockQty?: number;
  reservedQty?: number;
  availableQty?: number;
  physicalStock?: number;
  reservedStock?: number;
  availableStock?: number;
}

export interface IProductVariant {
  id?: string;
  name?: string | null;
  sku: string;
  barcode?: string | null;
  costPrice: number;
  sellingPrice: number;
  discountPrice?: number | null;
  attributes?: Record<string, string> | null;
  size?: string | null;
  color?: string | null;
  inventories?: IVariantBranchStock[];
  stocks?: IVariantBranchStock[];
}

export interface IProduct {
  id: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  categoryId?: string | null;
  brandId?: string | null;
  category?: ICategory | string | null;
  brand?: IBrand | string | null;
  thumbnailUrl?: string | null;
  imageUrl?: string | null;
  galleryUrls?: string[];
  isOnlineVisible: boolean;
  isActive?: boolean;
  variants: IProductVariant[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ICreateProductVariantDto {
  name?: string;
  sku: string;
  barcode?: string;
  costPrice: number;
  sellingPrice: number;
  discountPrice?: number | null;
  attributes?: Record<string, string>;
}

export interface ICreateProductDto {
  name: string;
  slug?: string;
  description?: string;
  categoryId?: string;
  brandId?: string;
  thumbnailUrl?: string;
  galleryUrls?: string[];
  isOnlineVisible?: boolean;
  isActive?: boolean;
  variants?: ICreateProductVariantDto[];
}

export interface IUpdateProductDto {
  name?: string;
  slug?: string;
  description?: string | null;
  categoryId?: string | null;
  brandId?: string | null;
  thumbnailUrl?: string | null;
  galleryUrls?: string[];
  isOnlineVisible?: boolean;
  isActive?: boolean;
}

export interface IProductLookupResult {
  id?: string;
  variantId: string;
  productId: string;
  productName: string;
  name?: string;
  thumbnailUrl?: string | null;
  imageUrl?: string | null;
  sku: string;
  barcode?: string | null;
  attributes?: Record<string, string> | null;
  sellingPrice: number;
  discountPrice?: number | null;
  availableStock: number;
}

export const getProductsAction = async (params?: {
  search?: string;
  branchId?: string;
}): Promise<IApiResponse<IProduct[]>> => {
  const query = new URLSearchParams();
  if (params?.search) query.set("search", params.search);
  if (params?.branchId && params.branchId !== "ALL") {
    query.set("branchId", params.branchId);
  }
  const qs = query.toString();
  const res = await serverFetch.get(`/products${qs ? `?${qs}` : ""}`);
  return parseApiResponse<IProduct[]>(res);
};

export const getProductByIdAction = async (
  id: string
): Promise<IApiResponse<IProduct>> => {
  const res = await serverFetch.get(`/products/${id}`);
  return parseApiResponse<IProduct>(res);
};

export const lookupProductByCodeAction = async (
  code: string,
  branchId?: string
): Promise<IApiResponse<IProductLookupResult>> => {
  const qs =
    branchId && branchId !== "ALL"
      ? `?branchId=${encodeURIComponent(branchId)}`
      : "";
  const res = await serverFetch.get(
    `/products/lookup/${encodeURIComponent(code.trim())}${qs}`
  );
  return parseApiResponse<IProductLookupResult>(res);
};

export const createProductAction = async (
  payload: ICreateProductDto
): Promise<IApiResponse<IProduct>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/products", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IProduct>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const updateProductAction = async (
  id: string,
  payload: IUpdateProductDto
): Promise<IApiResponse<IProduct>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>, {
    nullOnEmpty: ["description", "categoryId", "brandId", "thumbnailUrl"],
  });
  const res = await serverFetch.patch(`/products/${id}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IProduct>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/products");
    revalidatePath(`/dashboard/products/${id}/edit`);
  }
  return parsed;
};

export const addProductVariantAction = async (
  productId: string,
  payload: ICreateProductVariantDto
): Promise<IApiResponse<IProductVariant>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post(`/products/${productId}/variants`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IProductVariant>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const updateProductVariantAction = async (
  variantId: string,
  payload: Partial<ICreateProductVariantDto>
): Promise<IApiResponse<IProductVariant>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>, {
    nullOnEmpty: ["barcode", "name"],
  });
  const res = await serverFetch.patch(`/catalog/variants/${variantId}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IProductVariant>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const deleteProductAction = async (
  id: string
): Promise<IApiResponse<null>> => {
  const res = await serverFetch.delete(`/products/${id}`);
  const parsed = await parseApiResponse<null>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const getCategoriesAction = async (): Promise<
  IApiResponse<ICategory[]>
> => {
  const res = await serverFetch.get("/catalog/categories");
  return parseApiResponse<ICategory[]>(res);
};

export const createCategoryAction = async (payload: {
  name: string;
  slug?: string;
  parentId?: string;
}): Promise<IApiResponse<ICategory>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/catalog/categories", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseApiResponse<ICategory>(res);
};

export const getBrandsAction = async (): Promise<IApiResponse<IBrand[]>> => {
  const res = await serverFetch.get("/catalog/brands");
  return parseApiResponse<IBrand[]>(res);
};

export const createBrandAction = async (payload: {
  name: string;
  slug?: string;
}): Promise<IApiResponse<IBrand>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/catalog/brands", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseApiResponse<IBrand>(res);
};

export const uploadMediaAction = async (
  formData: FormData
): Promise<IApiResponse<{ url: string }>> => {
  const res = await serverFetch.post("/media/upload", {
    body: formData,
  });
  return parseApiResponse<{ url: string }>(res);
};

"use server";

import { revalidatePath } from "next/cache";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export interface IVariantBranchStock {
  branchId: string;
  branchName?: string;
  branchCode?: string;
  physicalStock: number;
  reservedStock: number;
  availableStock?: number;
}

export interface IProductVariant {
  id?: string;
  sku: string;
  barcode: string;
  size?: string | null;
  color?: string | null;
  costPrice: number;
  sellingPrice: number;
  discountPrice?: number | null;
  lowStockThreshold?: number;
  stocks?: IVariantBranchStock[];
}

export interface IProduct {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  brand?: string | null;
  imageUrl?: string | null;
  isOnlineVisible: boolean;
  variants: IProductVariant[];
  createdAt?: string;
  updatedAt?: string;
}

export interface IProductPayload {
  name: string;
  description?: string;
  category?: string;
  brand?: string;
  imageUrl?: string;
  isOnlineVisible: boolean;
  variants: Array<{
    id?: string;
    sku: string;
    barcode: string;
    size?: string;
    color?: string;
    costPrice: number;
    sellingPrice: number;
    discountPrice?: number | null;
    lowStockThreshold?: number;
  }>;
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

export const createProductAction = async (
  payload: IProductPayload
): Promise<IApiResponse<IProduct>> => {
  const res = await serverFetch.post("/products", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<IProduct>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const updateProductAction = async (
  id: string,
  payload: Partial<IProductPayload>
): Promise<IApiResponse<IProduct>> => {
  const res = await serverFetch.patch(`/products/${id}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<IProduct>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/products");
    revalidatePath(`/dashboard/products/${id}/edit`);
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

export const uploadMediaAction = async (
  formData: FormData
): Promise<IApiResponse<{ url: string }>> => {
  const res = await serverFetch.post("/media/upload", {
    body: formData,
  });
  return parseApiResponse<{ url: string }>(res);
};

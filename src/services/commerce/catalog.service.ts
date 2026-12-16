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

export interface IVariantBranchInventory {
  branchId: string;
  stockQty: number;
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
  branchInventory?: IVariantBranchInventory[];
  stockQty?: number;
  totalStock?: number;
  availableStock?: number;
  onlineAvailableStock?: number;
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
  stockQty?: number;
  totalStock?: number;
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

export interface IMediaUploadResult {
  url: string;
  key?: string;
  provider?: "cloudinary" | "imagekit" | "cloudflare_r2" | "imgbb" | string;
  originalName?: string;
  mimeType?: string;
  size?: number;
  folder?: string;
}

const VALID_FOLDER_REGEX = /^[a-zA-Z0-9_-]{1,50}$/;

function sanitizeMediaFolder(
  rawFolder: FormDataEntryValue | string | null | undefined,
  fallback = "products"
): string {
  if (typeof rawFolder !== "string") return fallback;
  const trimmed = rawFolder.trim();
  if (!trimmed) return fallback;
  if (VALID_FOLDER_REGEX.test(trimmed)) return trimmed;
  const sanitized = trimmed
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return VALID_FOLDER_REGEX.test(sanitized) ? sanitized : fallback;
}

export const uploadMediaAction = async (
  formData: FormData,
  folder = "products"
): Promise<IApiResponse<IMediaUploadResult>> => {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return {
      success: false,
      message: "No image file provided.",
      statusCode: 400,
    };
  }

  const targetFolder = sanitizeMediaFolder(
    formData.get("folder") ?? folder,
    "products"
  );
  const outgoing = new FormData();
  outgoing.append("file", file);
  outgoing.append("folder", targetFolder);

  const res = await serverFetch.post(
    `/media/upload?folder=${encodeURIComponent(targetFolder)}`,
    { body: outgoing }
  );
  return parseApiResponse<IMediaUploadResult>(res);
};

export const uploadManyMediaAction = async (
  formData: FormData,
  folder = "products"
): Promise<IApiResponse<IMediaUploadResult[]>> => {
  const rawEntries = formData.getAll("files");
  const fallbackEntries = rawEntries.length > 0 ? rawEntries : formData.getAll("file");
  const files = fallbackEntries.filter(
    (entry): entry is File => entry instanceof File && entry.size > 0
  );

  if (files.length === 0) {
    return {
      success: false,
      message: "No image files provided.",
      statusCode: 400,
    };
  }
  if (files.length > 10) {
    return {
      success: false,
      message: "You can upload at most 10 files at a time.",
      statusCode: 400,
    };
  }

  const targetFolder = sanitizeMediaFolder(
    formData.get("folder") ?? folder,
    "products"
  );
  const outgoing = new FormData();
  for (const file of files) {
    outgoing.append("files", file);
  }
  outgoing.append("folder", targetFolder);

  const res = await serverFetch.post(
    `/media/upload-many?folder=${encodeURIComponent(targetFolder)}`,
    { body: outgoing }
  );
  return parseApiResponse<IMediaUploadResult[]>(res);
};

export const aiEnhanceProductImageAction = async (
  formData: FormData
): Promise<IApiResponse<{ enhancedUrl: string }>> => {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return {
      success: false,
      message: "No image file provided for AI enhancement.",
      statusCode: 400,
    };
  }

  const outgoing = new FormData();
  outgoing.append("file", file);

  const res = await serverFetch.post("/products/ai-enhance-image", {
    body: outgoing,
  });
  return parseApiResponse<{ enhancedUrl: string }>(res);
};

export const aiEnhanceProductImageFromUrlAction = async (
  imageUrl: string
): Promise<IApiResponse<{ enhancedUrl: string }>> => {
  const trimmed = imageUrl.trim();
  if (!trimmed) {
    return {
      success: false,
      message: "Image URL is required for AI enhancement.",
      statusCode: 400,
    };
  }

  try {
    const fetched = await fetch(trimmed, { cache: "no-store" });
    if (!fetched.ok) {
      return {
        success: false,
        message: `Could not fetch source image (HTTP ${fetched.status}).`,
        statusCode: fetched.status,
      };
    }

    const contentType =
      fetched.headers.get("content-type")?.split(";")[0].trim() || "image/jpeg";
    const ext = contentType.includes("png")
      ? "png"
      : contentType.includes("webp")
        ? "webp"
        : "jpg";
    const buffer = await fetched.arrayBuffer();
    const file = new File([buffer], `product-image.${ext}`, {
      type: contentType,
    });

    const outgoing = new FormData();
    outgoing.append("file", file);
    const res = await serverFetch.post("/products/ai-enhance-image", {
      body: outgoing,
    });
    return parseApiResponse<{ enhancedUrl: string }>(res);
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error
          ? err.message
          : "Failed to fetch image for AI enhancement.",
      statusCode: 500,
    };
  }
};

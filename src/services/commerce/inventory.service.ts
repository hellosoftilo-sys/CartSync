"use server";

import { revalidatePath } from "next/cache";
import { cleanPayload } from "../../lib/payload-utils";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export type StockMovementType =
  | "PURCHASE"
  | "ADJUSTMENT"
  | "DAMAGE"
  | "ONLINE_RETURN"
  | "POS_SALE"
  | "ONLINE_RESERVE"
  | "TRANSFER_OUT"
  | "TRANSFER_IN";

export interface IInventoryItem {
  id: string;
  branchId: string;
  branch?: {
    id: string;
    name: string;
    code: string;
  } | null;
  branchName?: string;
  branchCode?: string;
  variantId: string;
  variant?: {
    id: string;
    name?: string | null;
    sku: string;
    barcode?: string | null;
    attributes?: Record<string, string> | null;
    product?: {
      id: string;
      name: string;
    } | null;
  } | null;
  productId?: string;
  productName?: string;
  sku?: string;
  barcode?: string | null;
  attributes?: Record<string, string> | null;
  size?: string | null;
  color?: string | null;
  stockQty?: number;
  reservedQty?: number;
  availableQty?: number;
  physicalStock?: number;
  reservedStock?: number;
  availableStock?: number;
  lowStockAlert?: number;
  lowStockThreshold?: number;
}

export interface IStockMovement {
  id: string;
  variantId: string;
  branchId: string;
  branchName?: string;
  type: string;
  quantity: number;
  quantityDelta?: number;
  previousStock?: number;
  newStock?: number;
  note?: string | null;
  reason?: string | null;
  referenceId?: string | null;
  createdByName?: string | null;
  createdAt: string;
}

export interface ICreateInventoryMovementDto {
  branchId: string;
  variantId: string;
  type: StockMovementType;
  quantity: number;
  referenceId?: string;
  note?: string;
}

export const getInventoryAction = async (params?: {
  branchId?: string;
  search?: string;
  lowStock?: boolean;
  limit?: number;
}): Promise<IApiResponse<IInventoryItem[]>> => {
  const query = new URLSearchParams();
  if (params?.branchId && params.branchId !== "ALL") {
    query.set("branchId", params.branchId);
  }
  if (params?.search) query.set("search", params.search);
  if (params?.lowStock) query.set("lowStock", "true");
  if (params?.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  const res = await serverFetch.get(`/inventory${qs ? `?${qs}` : ""}`);
  return parseApiResponse<IInventoryItem[]>(res);
};

export const createInventoryMovementAction = async (
  payload: ICreateInventoryMovementDto
): Promise<IApiResponse<IInventoryItem>> => {
  const body = cleanPayload({
    ...payload,
    quantity: Math.trunc(Number(payload.quantity)),
  } as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/inventory/movements", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IInventoryItem>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const updateLowStockAlertAction = async (
  branchId: string,
  variantId: string,
  lowStockAlert: number
): Promise<IApiResponse<IInventoryItem>> => {
  const res = await serverFetch.patch(
    `/inventory/${branchId}/${variantId}/alert`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lowStockAlert: Math.trunc(Number(lowStockAlert)) }),
    }
  );
  const parsed = await parseApiResponse<IInventoryItem>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
  }
  return parsed;
};

export const getInventoryLedgerAction = async (
  variantId: string,
  branchId?: string
): Promise<IApiResponse<IStockMovement[]>> => {
  const query = new URLSearchParams({ variantId });
  if (branchId && branchId !== "ALL") query.set("branchId", branchId);
  const res = await serverFetch.get(`/inventory/ledger?${query.toString()}`);
  return parseApiResponse<IStockMovement[]>(res);
};

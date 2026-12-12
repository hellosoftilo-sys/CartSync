"use server";

import { revalidatePath } from "next/cache";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export type StockAdjustmentType = "PURCHASE" | "DAMAGE" | "CORRECTION";

export interface IInventoryItem {
  id: string;
  branchId: string;
  branchName?: string;
  branchCode?: string;
  variantId: string;
  productId?: string;
  productName: string;
  sku: string;
  barcode?: string | null;
  size?: string | null;
  color?: string | null;
  physicalStock: number;
  reservedStock: number;
  availableStock: number;
  lowStockThreshold: number;
}

export interface IStockTransfer {
  id: string;
  fromBranchId: string;
  fromBranchName?: string;
  fromBranchCode?: string;
  toBranchId: string;
  toBranchName?: string;
  toBranchCode?: string;
  variantId: string;
  productName?: string;
  sku?: string;
  quantity: number;
  status: "PENDING" | "IN_TRANSIT" | "RECEIVED" | "CANCELLED";
  note?: string | null;
  createdAt: string;
}

export interface IStockMovement {
  id: string;
  variantId: string;
  branchId: string;
  branchName?: string;
  type: string;
  quantityDelta: number;
  previousStock?: number;
  newStock?: number;
  reason?: string | null;
  reference?: string | null;
  createdByName?: string | null;
  createdAt: string;
}

export interface IAdjustStockPayload {
  branchId: string;
  variantId: string;
  type: StockAdjustmentType;
  quantity: number;
  reason?: string;
}

export interface ICreateTransferPayload {
  fromBranchId: string;
  toBranchId: string;
  variantId: string;
  quantity: number;
  note?: string;
}

export const getInventoryAction = async (
  branchId?: string
): Promise<IApiResponse<IInventoryItem[]>> => {
  const qs =
    branchId && branchId !== "ALL"
      ? `?branchId=${encodeURIComponent(branchId)}`
      : "";
  const res = await serverFetch.get(`/inventory${qs}`);
  return parseApiResponse<IInventoryItem[]>(res);
};

export const adjustStockAction = async (
  payload: IAdjustStockPayload
): Promise<IApiResponse<IInventoryItem>> => {
  const res = await serverFetch.post("/inventory/adjust", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<IInventoryItem>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const getTransfersAction = async (
  branchId?: string
): Promise<IApiResponse<IStockTransfer[]>> => {
  const qs =
    branchId && branchId !== "ALL"
      ? `?branchId=${encodeURIComponent(branchId)}`
      : "";
  const res = await serverFetch.get(`/inventory/transfers${qs}`);
  return parseApiResponse<IStockTransfer[]>(res);
};

export const createTransferAction = async (
  payload: ICreateTransferPayload
): Promise<IApiResponse<IStockTransfer>> => {
  const res = await serverFetch.post("/inventory/transfers", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<IStockTransfer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
  }
  return parsed;
};

export const receiveTransferAction = async (
  transferId: string
): Promise<IApiResponse<IStockTransfer>> => {
  const res = await serverFetch.post(
    `/inventory/transfers/${transferId}/receive`
  );
  const parsed = await parseApiResponse<IStockTransfer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const getStockLedgerAction = async (
  variantId: string,
  branchId?: string
): Promise<IApiResponse<IStockMovement[]>> => {
  const query = new URLSearchParams({ variantId });
  if (branchId && branchId !== "ALL") query.set("branchId", branchId);
  const res = await serverFetch.get(`/inventory/movements?${query.toString()}`);
  return parseApiResponse<IStockMovement[]>(res);
};

"use server";

import { revalidatePath } from "next/cache";
import { cleanPayload } from "../../lib/payload-utils";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export type TransferStatus =
  | "PENDING"
  | "DISPATCHED"
  | "IN_TRANSIT"
  | "RECEIVED"
  | "CANCELLED";

export interface ITransferItem {
  id?: string;
  variantId: string;
  productName?: string;
  sku?: string;
  quantity: number;
}

export interface IStockTransfer {
  id: string;
  transferNumber?: string;
  fromBranchId: string;
  fromBranchName?: string;
  fromBranchCode?: string;
  toBranchId: string;
  toBranchName?: string;
  toBranchCode?: string;
  variantId?: string;
  productName?: string;
  sku?: string;
  quantity?: number;
  items?: ITransferItem[];
  status: TransferStatus;
  note?: string | null;
  createdAt: string;
}

export interface ICreateTransferDto {
  fromBranchId: string;
  toBranchId: string;
  note?: string;
  items: Array<{ variantId: string; quantity: number }>;
}

export const getTransfersAction = async (params?: {
  branchId?: string;
  status?: string;
}): Promise<IApiResponse<IStockTransfer[]>> => {
  const query = new URLSearchParams();
  if (params?.branchId && params.branchId !== "ALL") {
    query.set("branchId", params.branchId);
  }
  if (params?.status && params.status !== "ALL") {
    query.set("status", params.status);
  }
  const qs = query.toString();
  const res = await serverFetch.get(`/stock-transfers${qs ? `?${qs}` : ""}`);
  return parseApiResponse<IStockTransfer[]>(res);
};

export const createTransferAction = async (
  payload: ICreateTransferDto
): Promise<IApiResponse<IStockTransfer>> => {
  const body = cleanPayload({
    ...payload,
    items: payload.items.map((item) => ({
      variantId: item.variantId,
      quantity: Math.trunc(Number(item.quantity)),
    })),
  } as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/stock-transfers", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IStockTransfer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
  }
  return parsed;
};

export const dispatchTransferAction = async (
  transferId: string
): Promise<IApiResponse<IStockTransfer>> => {
  const res = await serverFetch.post(`/stock-transfers/${transferId}/dispatch`);
  const parsed = await parseApiResponse<IStockTransfer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
  }
  return parsed;
};

export const receiveTransferAction = async (
  transferId: string
): Promise<IApiResponse<IStockTransfer>> => {
  const res = await serverFetch.post(`/stock-transfers/${transferId}/receive`);
  const parsed = await parseApiResponse<IStockTransfer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const cancelTransferAction = async (
  transferId: string
): Promise<IApiResponse<IStockTransfer>> => {
  const res = await serverFetch.post(`/stock-transfers/${transferId}/cancel`);
  const parsed = await parseApiResponse<IStockTransfer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/inventory");
  }
  return parsed;
};

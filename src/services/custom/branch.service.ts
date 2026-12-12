"use server";

import { revalidatePath } from "next/cache";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export type BranchType = "STORE" | "WAREHOUSE";

export interface IBranch {
  id: string;
  name: string;
  code: string;
  type: BranchType;
  address?: string | null;
  phone?: string | null;
  isOnlineFulfillment: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ICreateBranchPayload {
  name: string;
  code: string;
  type: BranchType;
  address?: string;
  phone?: string;
  isOnlineFulfillment?: boolean;
  isActive?: boolean;
}

export interface IUpdateBranchPayload {
  name?: string;
  code?: string;
  type?: BranchType;
  address?: string;
  phone?: string;
  isOnlineFulfillment?: boolean;
  isActive?: boolean;
}

export const getBranchesAction = async (): Promise<IApiResponse<IBranch[]>> => {
  const res = await serverFetch.get("/branches");
  return parseApiResponse<IBranch[]>(res);
};

export const createBranchAction = async (
  payload: ICreateBranchPayload
): Promise<IApiResponse<IBranch>> => {
  const res = await serverFetch.post("/branches", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<IBranch>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/branches");
  }
  return parsed;
};

export const updateBranchAction = async (
  id: string,
  payload: IUpdateBranchPayload
): Promise<IApiResponse<IBranch>> => {
  const res = await serverFetch.patch(`/branches/${id}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<IBranch>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/branches");
  }
  return parsed;
};

export const deleteBranchAction = async (
  id: string
): Promise<IApiResponse<null>> => {
  const res = await serverFetch.delete(`/branches/${id}`);
  const parsed = await parseApiResponse<null>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/branches");
  }
  return parsed;
};

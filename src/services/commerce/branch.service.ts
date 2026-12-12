"use server";

import { revalidatePath } from "next/cache";
import { cleanPayload } from "../../lib/payload-utils";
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

export interface ICreateBranchDto {
  name: string;
  code: string;
  type?: BranchType;
  phone?: string;
  address?: string;
  isOnlineFulfillment?: boolean;
  isActive?: boolean;
}

export interface IUpdateBranchDto {
  name?: string;
  code?: string;
  type?: BranchType;
  phone?: string | null;
  address?: string | null;
  isOnlineFulfillment?: boolean;
  isActive?: boolean;
}

export const getBranchesAction = async (): Promise<IApiResponse<IBranch[]>> => {
  const res = await serverFetch.get("/branches");
  return parseApiResponse<IBranch[]>(res);
};

export const createBranchAction = async (
  payload: ICreateBranchDto
): Promise<IApiResponse<IBranch>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/branches", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IBranch>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/branches");
  }
  return parsed;
};

export const updateBranchAction = async (
  id: string,
  payload: IUpdateBranchDto
): Promise<IApiResponse<IBranch>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>, {
    nullOnEmpty: ["phone", "address"],
  });
  const res = await serverFetch.patch(`/branches/${id}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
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

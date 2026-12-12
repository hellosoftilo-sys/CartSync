"use server";

import { revalidatePath } from "next/cache";
import { cleanPayload } from "../../lib/payload-utils";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export interface ICustomer {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  totalOrders?: number;
  totalSpent?: number;
  dueBalance: number;
  createdAt?: string;
}

export const getCustomersAction = async (
  search?: string
): Promise<IApiResponse<ICustomer[]>> => {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  const res = await serverFetch.get(`/customers${qs}`);
  return parseApiResponse<ICustomer[]>(res);
};

export const lookupCustomerByPhoneAction = async (
  phone: string
): Promise<IApiResponse<ICustomer | null>> => {
  const res = await serverFetch.get(
    `/customers/phone/${encodeURIComponent(phone.trim())}`
  );
  return parseApiResponse<ICustomer | null>(res);
};

export const createCustomerAction = async (payload: {
  name: string;
  phone: string;
  email?: string;
  address?: string;
}): Promise<IApiResponse<ICustomer>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/customers", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<ICustomer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/customers");
  }
  return parsed;
};

export const updateCustomerAction = async (
  id: string,
  payload: {
    name?: string;
    phone?: string;
    email?: string | null;
    address?: string | null;
  }
): Promise<IApiResponse<ICustomer>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>, {
    nullOnEmpty: ["email", "address"],
  });
  const res = await serverFetch.patch(`/customers/${id}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<ICustomer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/customers");
  }
  return parsed;
};

export const payCustomerDueAction = async (
  customerId: string,
  payload: { amount: number; paymentMethod?: string; note?: string }
): Promise<IApiResponse<ICustomer>> => {
  const body = cleanPayload({
    amount: Number(payload.amount),
    paymentMethod: payload.paymentMethod,
    note: payload.note,
  } as unknown as Record<string, unknown>);
  const res = await serverFetch.post(`/customers/${customerId}/pay-due`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<ICustomer>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/customers");
    revalidatePath("/dashboard/orders");
  }
  return parsed;
};

"use server";

import { revalidatePath } from "next/cache";
import { cleanPayload } from "../lib/payload-utils";
import { serverFetch } from "../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "./core/api.types";

export type CashShiftStatus = "OPEN" | "CLOSED";

export type PettyCashCategory =
  | "TEA_SNACKS"
  | "COURIER_DELIVERY"
  | "UTILITY_BILL"
  | "SHOP_SUPPLIES"
  | "TRANSPORT"
  | "OTHER";

export type PettyCashPaymentSource = "CASH_DRAWER" | "BKASH_MERCHANT" | "OTHER";

export interface IPettyCashExpense {
  id: string;
  shiftId?: string;
  category: PettyCashCategory | string;
  amount: number;
  description: string;
  paymentSource?: PettyCashPaymentSource;
  recordedByName?: string | null;
  createdAt: string;
}

export interface ICashShift {
  id: string;
  branchId: string;
  branchName?: string;
  branchCode?: string;
  branchAddress?: string | null;
  branchPhone?: string | null;
  branch?: {
    id: string;
    name: string;
    code?: string;
    address?: string | null;
    phone?: string | null;
  } | null;
  status: CashShiftStatus;
  openedAt: string;
  closedAt?: string | null;
  openedById?: string;
  openedByName?: string | null;
  openedBy?: { id?: string; name?: string | null; email?: string | null } | null;
  closedById?: string | null;
  closedByName?: string | null;
  closedBy?: { id?: string; name?: string | null; email?: string | null } | null;
  openingCash: number;
  cashSales: number;
  bkashSales: number;
  nagadSales: number;
  cardSales: number;
  cashDueCollections: number;
  cashRefunds: number;
  pettyCashTotal: number;
  expectedCashInDrawer: number;
  expectedCash?: number | string | null;
  countedCash?: number | string | null;
  actualCash?: number | string | null;
  closingCash?: number | string | null;
  discrepancy?: number | string | null;
  difference?: number | string | null;
  cashDifference?: number | string | null;
  variance?: number | string | null;
  closingNote?: string | null;
  expenses?: IPettyCashExpense[];
  pettyCashExpenses?: IPettyCashExpense[];
}

export interface IOpenShiftPayload {
  branchId: string;
  openingCash: number;
}

export interface IRecordPettyCashPayload {
  category: PettyCashCategory | string;
  amount: number;
  description: string;
  paymentSource?: PettyCashPaymentSource;
}

export interface ICloseShiftPayload {
  countedCash: number;
  closingNote?: string;
}

export interface IGetShiftHistoryParams {
  branchId?: string;
  status?: CashShiftStatus;
  page?: number;
  limit?: number;
}

export const getActiveShift = async (
  branchId: string
): Promise<IApiResponse<ICashShift | null>> => {
  if (!branchId?.trim()) {
    return { success: true, message: "No branch selected", data: null };
  }
  const query = new URLSearchParams({ branchId: branchId.trim() });
  const res = await serverFetch.get(`/cash-shifts/active?${query.toString()}`);
  return parseApiResponse<ICashShift | null>(res);
};

export const openShift = async (
  payload: IOpenShiftPayload
): Promise<IApiResponse<ICashShift>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/cash-shifts/open", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<ICashShift>(res);
  if (parsed.success) {
    revalidatePath("/pos");
    revalidatePath("/dashboard/cash-register");
  }
  return parsed;
};

export const recordPettyCashExpense = async (
  shiftId: string,
  payload: IRecordPettyCashPayload
): Promise<IApiResponse<IPettyCashExpense>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post(
    `/cash-shifts/${encodeURIComponent(shiftId)}/expenses`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  const parsed = await parseApiResponse<IPettyCashExpense>(res);
  if (parsed.success) {
    revalidatePath("/pos");
    revalidatePath("/dashboard/cash-register");
  }
  return parsed;
};

export const closeShift = async (
  shiftId: string,
  payload: ICloseShiftPayload
): Promise<IApiResponse<ICashShift>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post(
    `/cash-shifts/${encodeURIComponent(shiftId)}/close`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  const parsed = await parseApiResponse<ICashShift>(res);
  if (parsed.success) {
    revalidatePath("/pos");
    revalidatePath("/dashboard/cash-register");
  }
  return parsed;
};

export const getShiftHistory = async (
  params?: IGetShiftHistoryParams
): Promise<IApiResponse<ICashShift[]>> => {
  const query = new URLSearchParams();
  if (params?.branchId && params.branchId !== "ALL") {
    query.set("branchId", params.branchId);
  }
  if (params?.status) {
    query.set("status", params.status);
  }
  if (typeof params?.page === "number") {
    query.set("page", String(params.page));
  }
  if (typeof params?.limit === "number") {
    query.set("limit", String(params.limit));
  }
  const qs = query.toString();
  const res = await serverFetch.get(`/cash-shifts${qs ? `?${qs}` : ""}`);
  return parseApiResponse<ICashShift[]>(res);
};

"use server";

import { revalidatePath } from "next/cache";
import { connection } from "next/server";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";
import type { DeadStockDays } from "../commerce/dead-stock.service";

export interface IStoreSettings {
  deadStockAlertDays: DeadStockDays;
  deadStockAlertEnabled: boolean;
  [key: string]: unknown;
}

export interface IUpdateStoreSettingsDto {
  deadStockAlertDays?: DeadStockDays;
  deadStockAlertEnabled?: boolean;
}

const normalizeDeadStockDays = (value: unknown): DeadStockDays => {
  const num = Number(value);
  if (num === 30 || num === 60 || num === 90) return num;
  return 60;
};

export const getStoreSettingsAction = async (): Promise<
  IApiResponse<IStoreSettings>
> => {
  await connection();
  const res = await serverFetch.get("/settings");
  const parsed = await parseApiResponse<Partial<IStoreSettings>>(res);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.message,
      data: {
        deadStockAlertDays: 60,
        deadStockAlertEnabled: true,
      },
    };
  }

  return {
    success: true,
    message: parsed.message,
    data: {
      ...(parsed.data ?? {}),
      deadStockAlertDays: normalizeDeadStockDays(
        parsed.data?.deadStockAlertDays
      ),
      deadStockAlertEnabled:
        typeof parsed.data?.deadStockAlertEnabled === "boolean"
          ? parsed.data.deadStockAlertEnabled
          : true,
    },
  };
};

export const updateStoreSettingsAction = async (
  payload: IUpdateStoreSettingsDto
): Promise<IApiResponse<IStoreSettings>> => {
  const res = await serverFetch.patch("/settings", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<Partial<IStoreSettings>>(res);

  if (parsed.success) {
    revalidatePath("/admin/settings");
    revalidatePath("/inventory/dead-stock");
  }

  return {
    success: parsed.success,
    message: parsed.message,
    data: parsed.data
      ? {
          ...parsed.data,
          deadStockAlertDays: normalizeDeadStockDays(
            parsed.data.deadStockAlertDays ?? payload.deadStockAlertDays
          ),
          deadStockAlertEnabled:
            typeof parsed.data.deadStockAlertEnabled === "boolean"
              ? parsed.data.deadStockAlertEnabled
              : Boolean(payload.deadStockAlertEnabled),
        }
      : undefined,
  };
};

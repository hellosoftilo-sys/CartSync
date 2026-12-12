"use server";

import { serverFetch } from "../../lib/serverFetch";
import type { IBackupFile, ISystemHealth } from "../../types/system.types";
import { parseApiResponse, type IApiResponse } from "./api.types";

export const getSystemHealth = async (): Promise<
  IApiResponse<ISystemHealth>
> => {
  const res = await serverFetch.get("/system-health");
  try {
    const json = (await res.json()) as Partial<IApiResponse<ISystemHealth>> & {
      error?: string;
    } & Partial<ISystemHealth>;

    const payload =
      json && typeof json === "object" && "data" in json && json.data !== undefined
        ? json.data
        : "database" in json && "memory" in json
        ? (json as ISystemHealth)
        : undefined;

    return {
      success: typeof json.success === "boolean" ? json.success : res.ok,
      message:
        json.message ??
        json.error ??
        (res.ok ? "Success" : `Request failed (${res.status})`),
      data: payload,
      meta: json.meta,
    };
  } catch {
    return {
      success: res.ok,
      message: res.ok
        ? "Success"
        : `Request failed with status ${res.status}`,
    };
  }
};

export const getBackups = async (): Promise<IApiResponse<IBackupFile[]>> => {
  const res = await serverFetch.get("/system-health/backups");
  return parseApiResponse<IBackupFile[]>(res);
};

export const createManualBackup = async (): Promise<
  IApiResponse<IBackupFile>
> => {
  const res = await serverFetch.post("/system-health/backups");
  return parseApiResponse<IBackupFile>(res);
};

export const getBackupDownloadUrl = async (
  filename: string
): Promise<string> => {
  return `/api/system-health/backups/${encodeURIComponent(filename)}/download`;
};

export const restoreBackup = async (
  filename: string
): Promise<IApiResponse<null>> => {
  const res = await serverFetch.post("/system-health/backups/restore", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, confirm: true }),
  });
  return parseApiResponse<null>(res);
};

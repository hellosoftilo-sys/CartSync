"use server";

import { revalidatePath } from "next/cache";
import { connection } from "next/server";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export type StorageProvider =
  | "SYSTEM_DEFAULT"
  | "CLOUDINARY"
  | "IMGBB"
  | "IMAGEKIT"
  | "CLOUDFLARE_R2";

export interface IStorageCredentials {
  // Cloudinary
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
  // ImgBB
  imgbbApiKey?: string;
  // ImageKit
  urlEndpoint?: string;
  publicKey?: string;
  privateKey?: string;
  // Cloudflare R2
  endpoint?: string;
  bucket?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  publicBaseUrl?: string;
}

export interface IStorageSettings {
  provider: StorageProvider;
  isConfigured: boolean;
  verifiedAt?: string | null;
  credentials: IStorageCredentials;
  maskedCredentials: Partial<Record<keyof IStorageCredentials, string>>;
  savedCredentialFields?: string[];
  updatedAt?: string;
}

export interface IUpdateStorageSettingsDto {
  provider: StorageProvider;
  credentials?: IStorageCredentials;
}

export interface ITestStorageConnectionResult {
  connected: boolean;
  provider?: StorageProvider;
  sampleUrl?: string;
  latencyMs?: number;
  message?: string;
}

const VALID_PROVIDERS: StorageProvider[] = [
  "SYSTEM_DEFAULT",
  "CLOUDINARY",
  "IMGBB",
  "IMAGEKIT",
  "CLOUDFLARE_R2",
];

const CREDENTIAL_KEYS: (keyof IStorageCredentials)[] = [
  "cloudName",
  "apiKey",
  "apiSecret",
  "imgbbApiKey",
  "urlEndpoint",
  "publicKey",
  "privateKey",
  "endpoint",
  "bucket",
  "accessKeyId",
  "secretAccessKey",
  "publicBaseUrl",
];

function normalizeProvider(value: unknown): StorageProvider {
  if (typeof value === "string") {
    const upper = value.toUpperCase().trim().replace(/-/g, "_");
    if (upper === "DEFAULT" || upper === "SYSTEM" || upper === "LOCAL") {
      return "SYSTEM_DEFAULT";
    }
    if (upper === "R2") return "CLOUDFLARE_R2";
    if (VALID_PROVIDERS.includes(upper as StorageProvider)) {
      return upper as StorageProvider;
    }
  }
  return "SYSTEM_DEFAULT";
}

function isMaskedValue(val: unknown): boolean {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return /^[•*]+/.test(trimmed) || trimmed.includes("••••");
}

function normalizeStorageSettings(
  raw: Record<string, unknown> | undefined
): IStorageSettings {
  if (!raw) {
    return {
      provider: "SYSTEM_DEFAULT",
      isConfigured: false,
      verifiedAt: null,
      credentials: {},
      maskedCredentials: {},
      savedCredentialFields: [],
    };
  }

  const provider = normalizeProvider(raw.provider ?? raw.storageProvider);
  const rawCreds =
    (typeof raw.maskedCredentials === "object" && raw.maskedCredentials !== null
      ? (raw.maskedCredentials as Record<string, unknown>)
      : typeof raw.credentials === "object" && raw.credentials !== null
        ? (raw.credentials as Record<string, unknown>)
        : raw) ?? {};

  const savedFields = new Set<string>();
  const credentials: IStorageCredentials = {};
  const maskedCredentials: Partial<Record<keyof IStorageCredentials, string>> =
    {};

  for (const key of CREDENTIAL_KEYS) {
    const val = rawCreds[key];
    if (typeof val === "string" && val.trim().length > 0) {
      const trimmed = val.trim();
      if (isMaskedValue(trimmed)) {
        savedFields.add(key);
        maskedCredentials[key] = trimmed;
        credentials[key] = "";
      } else {
        credentials[key] = trimmed;
      }
    }
  }

  return {
    provider,
    isConfigured:
      typeof raw.isConfigured === "boolean"
        ? raw.isConfigured
        : provider !== "SYSTEM_DEFAULT",
    verifiedAt:
      typeof raw.verifiedAt === "string"
        ? raw.verifiedAt
        : typeof raw.storageVerifiedAt === "string"
          ? raw.storageVerifiedAt
          : null,
    credentials,
    maskedCredentials,
    savedCredentialFields: Array.from(savedFields),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
  };
}

export const getStorageSettingsAction = async (): Promise<
  IApiResponse<IStorageSettings>
> => {
  await connection();
  const res = await serverFetch.get("/settings/storage");
  const parsed = await parseApiResponse<Record<string, unknown>>(res);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.message,
      data: {
        provider: "SYSTEM_DEFAULT",
        isConfigured: false,
        verifiedAt: null,
        credentials: {},
        maskedCredentials: {},
        savedCredentialFields: [],
      },
    };
  }

  return {
    success: true,
    message: parsed.message,
    data: normalizeStorageSettings(parsed.data),
  };
};

export const updateStorageSettingsAction = async (
  payload: IUpdateStorageSettingsDto
): Promise<IApiResponse<IStorageSettings>> => {
  const res = await serverFetch.patch("/settings/storage", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const parsed = await parseApiResponse<Record<string, unknown>>(res);

  if (parsed.success) {
    revalidatePath("/admin/settings");
  }

  return {
    success: parsed.success,
    message: parsed.message,
    statusCode: parsed.statusCode,
    data: parsed.data ? normalizeStorageSettings(parsed.data) : undefined,
  };
};

export const testStorageSettingsAction = async (
  payload: IUpdateStorageSettingsDto
): Promise<IApiResponse<ITestStorageConnectionResult>> => {
  const startedAt = Date.now();
  const res = await serverFetch.post("/settings/storage/test", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const elapsedMs = Math.max(1, Date.now() - startedAt);
  const parsed = await parseApiResponse<{
    success?: boolean;
    connected?: boolean;
    provider?: StorageProvider;
    sampleUrl?: string;
    latencyMs?: number;
    message?: string;
  }>(res);

  const latencyMs =
    typeof parsed.data?.latencyMs === "number" &&
    Number.isFinite(parsed.data.latencyMs)
      ? Math.round(parsed.data.latencyMs)
      : elapsedMs;

  const isConnected =
    parsed.success &&
    parsed.data?.success !== false &&
    parsed.data?.connected !== false;

  return {
    success: parsed.success,
    message: parsed.message,
    statusCode: parsed.statusCode,
    data: {
      connected: isConnected,
      provider: parsed.data?.provider,
      sampleUrl: parsed.data?.sampleUrl,
      latencyMs,
      message: parsed.data?.message ?? parsed.message,
    },
  };
};

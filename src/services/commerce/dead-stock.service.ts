"use server";

import { revalidatePath } from "next/cache";
import { serverFetch } from "../../lib/serverFetch";
import {
  parseApiResponse,
  type IApiResponse,
  type IPaginationMeta,
} from "../core/api.types";

export type DeadStockDays = 30 | 60 | 90;
export type DeadStockScope = "VARIANT" | "PRODUCT";

export interface IDeadStockSummary {
  thresholdDays: number;
  totalUnsoldItems: number;
  totalBlockedUnits: number;
  totalBlockedCapital: number;
  potentialRetailValue: number;
}

export interface IDeadStockItem {
  productId: string;
  productName: string;
  thumbnailUrl?: string | null;
  categoryName?: string | null;
  variantId?: string | null;
  variantName?: string | null;
  sku: string;
  barcode?: string | null;
  stockQty: number;
  costPrice: number;
  sellingPrice: number;
  discountPrice?: number | null;
  blockedCapital: number;
  lastSoldAt: string | null;
  daysUnsold: number;
}

export interface IDeadStockMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface IDeadStockResponse {
  summary: IDeadStockSummary;
  items: IDeadStockItem[];
  meta: IDeadStockMeta;
}

export interface IGetDeadStockParams {
  days?: DeadStockDays;
  scope?: DeadStockScope;
  categoryId?: string;
  branchId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface IQuickDiscountPayload {
  discountPrice?: number | null;
  discountPercent?: number;
}

export interface IQuickDiscountResult {
  variantId: string;
  sellingPrice: number;
  discountPrice: number | null;
}

const DEFAULT_SUMMARY = (days: number): IDeadStockSummary => ({
  thresholdDays: days,
  totalUnsoldItems: 0,
  totalBlockedUnits: 0,
  totalBlockedCapital: 0,
  potentialRetailValue: 0,
});

const DEFAULT_META = (page = 1, limit = 20): IDeadStockMeta => ({
  total: 0,
  page,
  limit,
  totalPages: 1,
});

export const getDeadStockAction = async (
  params: IGetDeadStockParams = {}
): Promise<IApiResponse<IDeadStockResponse>> => {
  const days = params.days ?? 60;
  const scope = params.scope ?? "VARIANT";
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const query = new URLSearchParams();
  query.set("days", String(days));
  query.set("scope", scope);
  query.set("page", String(page));
  query.set("limit", String(limit));
  if (params.categoryId && params.categoryId !== "ALL") {
    query.set("categoryId", params.categoryId);
  }
  if (params.branchId && params.branchId !== "ALL") {
    query.set("branchId", params.branchId);
  }
  if (params.search?.trim()) {
    query.set("search", params.search.trim());
  }

  const res = await serverFetch.get(`/inventory/dead-stock?${query.toString()}`);

  try {
    const json = (await res.json()) as {
      success?: boolean;
      message?: string;
      error?: string;
      data?: Partial<IDeadStockResponse> & {
        summary?: IDeadStockSummary;
        items?: IDeadStockItem[];
        meta?: IDeadStockMeta;
      };
      summary?: IDeadStockSummary;
      items?: IDeadStockItem[];
      meta?: IPaginationMeta & { totalPages?: number };
    };

    const success = typeof json.success === "boolean" ? json.success : res.ok;
    const rawData = json.data ?? json;

    const summary: IDeadStockSummary = {
      ...DEFAULT_SUMMARY(days),
      ...(rawData.summary ?? {}),
    };

    const items: IDeadStockItem[] = Array.isArray(rawData.items)
      ? rawData.items
      : [];

    const rawMeta = rawData.meta ?? json.meta;
    const meta: IDeadStockMeta = {
      total: rawMeta?.total ?? items.length,
      page: rawMeta?.page ?? page,
      limit: rawMeta?.limit ?? limit,
      totalPages:
        rawMeta?.totalPages ??
        Math.max(1, Math.ceil((rawMeta?.total ?? items.length) / limit)),
    };

    return {
      success,
      message:
        json.message ??
        json.error ??
        (res.ok ? "Success" : `Request failed (${res.status})`),
      data: { summary, items, meta },
    };
  } catch {
    return {
      success: false,
      message: `Request failed with status ${res.status}`,
      data: {
        summary: DEFAULT_SUMMARY(days),
        items: [],
        meta: DEFAULT_META(page, limit),
      },
    };
  }
};

export const applyQuickDiscountAction = async (
  variantId: string,
  payload: IQuickDiscountPayload
): Promise<IApiResponse<IQuickDiscountResult>> => {
  const res = await serverFetch.patch(
    `/inventory/dead-stock/${encodeURIComponent(variantId)}/quick-discount`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  const parsed = await parseApiResponse<IQuickDiscountResult>(res);
  if (parsed.success) {
    revalidatePath("/inventory/dead-stock");
    revalidatePath("/dashboard/products");
  }
  return parsed;
};

export const runDeadStockAlertCheckAction = async (): Promise<
  IApiResponse<{ notifiedCount?: number; message?: string } | null>
> => {
  const res = await serverFetch.post("/inventory/dead-stock/run-alert-check");
  return parseApiResponse<{ notifiedCount?: number; message?: string } | null>(
    res
  );
};

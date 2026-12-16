"use server";

import { revalidatePath } from "next/cache";
import { connection } from "next/server";
import { cleanPayload } from "../../lib/payload-utils";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export type AudienceSegmentKey = "VIP_REPEAT" | "INACTIVE_60_DAYS" | "ALL_CUSTOMERS";

export type DiscountType = "FLAT" | "PERCENT";

export interface IStorefrontBanner {
  id?: string;
  headline: string;
  badgeText: string;
  couponCode: string;
  endsAt: string;
  ctaText: string;
  ctaLink: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface IAudienceSegment {
  key: AudienceSegmentKey;
  label: string;
  description: string;
  count: number;
}

export interface IAudiencesSummary {
  vipRepeatBuyers: number;
  inactive60Days: number;
  allCustomers: number;
  segments?: IAudienceSegment[];
}

export interface ICampaignRecipient {
  id: string;
  customerId?: string;
  customerName: string;
  phone: string;
  message: string;
  whatsappDeepLink: string;
  status?: "PENDING" | "SENT";
  sentAt?: string | null;
}

export interface ICampaignRecord {
  id: string;
  name?: string;
  segment: AudienceSegmentKey | string;
  templateKey?: string;
  messageTemplate: string;
  couponCode?: string | null;
  discountType?: DiscountType | null;
  discountValue?: number | null;
  expiresAt?: string | null;
  recipientCount: number;
  sentCount?: number;
  status?: string;
  createdAt: string;
  recipients?: ICampaignRecipient[];
}

export interface ISendCampaignDto {
  name?: string;
  segment: AudienceSegmentKey;
  messageTemplate: string;
  couponCode?: string;
  discountType?: DiscountType;
  discountValue?: number;
  expiresAt?: string;
}

export interface ISendCampaignResponse {
  campaign: ICampaignRecord;
  recipients: ICampaignRecipient[];
}

export interface ICouponValidationDto {
  code: string;
  subtotal: number;
  channel?: "ONLINE" | "POS";
  customerPhone?: string;
}

export interface ICouponValidationResult {
  valid: boolean;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  message?: string;
  expiresAt?: string | null;
}

function unwrapBanner(data: unknown): IStorefrontBanner | null {
  if (!data || typeof data !== "object") return null;
  if ("banner" in data) {
    const inner = (data as { banner?: IStorefrontBanner | null }).banner;
    return inner ?? null;
  }
  if ("headline" in data) {
    return data as IStorefrontBanner;
  }
  return null;
}

export const getStorefrontBannerAction = async (): Promise<
  IApiResponse<IStorefrontBanner | null>
> => {
  await connection();
  const res = await serverFetch.get("/storefront/banner");
  const parsed = await parseApiResponse<unknown>(res);
  return {
    ...parsed,
    data: unwrapBanner(parsed.data),
  };
};

export const getAdminBannerAction = async (): Promise<
  IApiResponse<IStorefrontBanner | null>
> => {
  await connection();
  const res = await serverFetch.get("/marketing/banner");
  if (res.ok) {
    const parsed = await parseApiResponse<unknown>(res);
    return {
      ...parsed,
      data: unwrapBanner(parsed.data),
    };
  }
  const fallback = await serverFetch.get("/storefront/banner");
  const parsed = await parseApiResponse<unknown>(fallback);
  return {
    ...parsed,
    data: unwrapBanner(parsed.data),
  };
};

export const updateBannerAction = async (
  payload: IStorefrontBanner
): Promise<IApiResponse<IStorefrontBanner>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.put("/marketing/banner", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<unknown>(res);
  const unwrapped = unwrapBanner(parsed.data);
  if (parsed.success) {
    revalidatePath("/dashboard/campaigns");
    revalidatePath("/shop");
    revalidatePath("/shop/checkout");
  }
  return {
    ...parsed,
    data: (unwrapped ?? parsed.data) as IStorefrontBanner,
  };
};

export const getMarketingAudiencesAction = async (): Promise<
  IApiResponse<IAudiencesSummary>
> => {
  await connection();
  const res = await serverFetch.get("/marketing/audiences");
  return parseApiResponse<IAudiencesSummary>(res);
};

export const getCampaignsHistoryAction = async (): Promise<
  IApiResponse<ICampaignRecord[]>
> => {
  await connection();
  const res = await serverFetch.get("/marketing/campaigns");
  return parseApiResponse<ICampaignRecord[]>(res);
};

export const sendWhatsAppCampaignAction = async (
  payload: ISendCampaignDto
): Promise<IApiResponse<ISendCampaignResponse>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/marketing/campaigns/send", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<ISendCampaignResponse>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/campaigns");
  }
  return parsed;
};

export const validateCouponAction = async (
  payload: ICouponValidationDto
): Promise<IApiResponse<ICouponValidationResult>> => {
  const body = cleanPayload({
    ...payload,
    code: payload.code.trim().toUpperCase(),
  } as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/marketing/coupons/validate", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseApiResponse<ICouponValidationResult>(res);
};

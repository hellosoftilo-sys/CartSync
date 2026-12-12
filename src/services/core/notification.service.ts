"use server";

import { serverFetch } from "../../lib/serverFetch";
import type {
  IEmailTemplate,
  IMailConfig,
  INotification,
  INotificationListPayload,
  IPushSubscriptionPayload,
  IUpdateEmailTemplatePayload,
  IUpdateMailConfigPayload,
  IVapidKeyResponse,
} from "../../types/notification.types";
import { parseApiResponse, type IApiResponse } from "./api.types";

export const getMyNotifications = async (
  page = 1,
  limit = 15
): Promise<IApiResponse<INotificationListPayload>> => {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  const res = await serverFetch.get(`/notifications?${params.toString()}`);

  try {
    const json = (await res.json()) as Partial<
      IApiResponse<INotificationListPayload | INotification[]>
    > & {
      error?: string;
      unreadCount?: number;
      meta?: IApiResponse["meta"] & { unreadCount?: number };
    };

    let items: INotification[] = [];
    let unreadCount = 0;

    if (Array.isArray(json.data)) {
      items = json.data;
      unreadCount =
        json.unreadCount ??
        json.meta?.unreadCount ??
        items.filter((item) => !item.isRead).length;
    } else if (json.data && typeof json.data === "object") {
      const dataObj = json.data as Partial<INotificationListPayload> & {
        notifications?: INotification[];
      };
      items = Array.isArray(dataObj.items)
        ? dataObj.items
        : Array.isArray(dataObj.notifications)
        ? dataObj.notifications
        : [];
      unreadCount =
        typeof dataObj.unreadCount === "number"
          ? dataObj.unreadCount
          : json.unreadCount ??
            json.meta?.unreadCount ??
            items.filter((item) => !item.isRead).length;
    }

    return {
      success: typeof json.success === "boolean" ? json.success : res.ok,
      message:
        json.message ??
        json.error ??
        (res.ok ? "Success" : `Request failed (${res.status})`),
      data: { items, unreadCount },
      meta: json.meta,
    };
  } catch {
    return {
      success: res.ok,
      message: res.ok
        ? "Success"
        : `Request failed with status ${res.status}`,
      data: { items: [], unreadCount: 0 },
    };
  }
};

export const markNotificationRead = async (
  id: string
): Promise<IApiResponse<INotification>> => {
  const res = await serverFetch.patch(
    `/notifications/${encodeURIComponent(id)}/read`
  );
  return parseApiResponse<INotification>(res);
};

export const markAllNotificationsRead = async (): Promise<
  IApiResponse<null>
> => {
  const res = await serverFetch.patch("/notifications/read-all");
  return parseApiResponse<null>(res);
};

export const getVapidPublicKey = async (): Promise<
  IApiResponse<IVapidKeyResponse>
> => {
  const res = await serverFetch.get("/notifications/push/vapid-public-key");
  return parseApiResponse<IVapidKeyResponse>(res);
};

export const subscribeDevicePush = async (
  subscription: IPushSubscriptionPayload
): Promise<IApiResponse<null>> => {
  const res = await serverFetch.post("/notifications/push/subscribe", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription),
  });
  return parseApiResponse<null>(res);
};

export const getMailConfig = async (): Promise<IApiResponse<IMailConfig>> => {
  const res = await serverFetch.get("/admin/notifications/mail-config");
  return parseApiResponse<IMailConfig>(res);
};

export const updateMailConfig = async (
  payload: IUpdateMailConfigPayload
): Promise<IApiResponse<IMailConfig>> => {
  const res = await serverFetch.put("/admin/notifications/mail-config", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<IMailConfig>(res);
};

export const sendTestEmail = async (
  toEmail: string
): Promise<IApiResponse<null>> => {
  const res = await serverFetch.post("/admin/notifications/mail-config/test", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ toEmail }),
  });
  return parseApiResponse<null>(res);
};

export const getEmailTemplates = async (): Promise<
  IApiResponse<IEmailTemplate[]>
> => {
  const res = await serverFetch.get("/admin/notifications/templates");
  return parseApiResponse<IEmailTemplate[]>(res);
};

export const updateEmailTemplate = async (
  id: string,
  payload: IUpdateEmailTemplatePayload
): Promise<IApiResponse<IEmailTemplate>> => {
  const res = await serverFetch.patch(
    `/admin/notifications/templates/${encodeURIComponent(id)}`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return parseApiResponse<IEmailTemplate>(res);
};

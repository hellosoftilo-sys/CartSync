export type NotificationType =
  | "INFO"
  | "SUCCESS"
  | "WARNING"
  | "ERROR"
  | "SYSTEM"
  | string;

export interface INotification {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  link?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
}

export interface INotificationListPayload {
  items: INotification[];
  unreadCount: number;
}

export interface IPushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface IPushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: IPushSubscriptionKeys;
  userAgent?: string;
}

export interface IVapidKeyResponse {
  publicKey: string;
}

export interface IMailConfig {
  id?: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  hasPassword?: boolean;
  fromName: string;
  fromEmail: string;
  isEnabled: boolean;
  updatedAt?: string;
}

export interface IUpdateMailConfigPayload {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  fromName: string;
  fromEmail: string;
  isEnabled: boolean;
}

export interface IEmailTemplate {
  id: string;
  eventKey: string;
  name?: string;
  description?: string | null;
  subject: string;
  htmlBody: string;
  variables?: string[];
  toRecipients?: string[];
  ccRecipients?: string[];
  bccRecipients?: string[];
  isActive: boolean;
  updatedAt?: string;
}

export interface IUpdateEmailTemplatePayload {
  subject?: string;
  htmlBody?: string;
  toRecipients?: string[];
  ccRecipients?: string[];
  bccRecipients?: string[];
  isActive?: boolean;
}

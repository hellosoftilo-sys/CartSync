"use server";

import { revalidatePath } from "next/cache";
import { cleanPayload } from "../../lib/payload-utils";
import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";

export type OrderChannel = "POS" | "ONLINE";
export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PACKED"
  | "SHIPPED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "RETURNED"
  | "REFUNDED";

export type PaymentMethod =
  | "CASH"
  | "BKASH"
  | "NAGAD"
  | "CARD"
  | "COD"
  | "DUE"
  | "SPLIT";

export interface IPaymentDetailDto {
  method: PaymentMethod;
  amount: number;
  trxId?: string;
}

export interface IOrderItem {
  id?: string;
  variantId: string;
  productName: string;
  sku: string;
  size?: string | null;
  color?: string | null;
  quantity: number;
  returnedQuantity?: number;
  returnedQty?: number;
  unitPrice: number;
  discount?: number;
  totalPrice: number;
}

export interface IOrderPayment {
  method: string;
  amount: number;
  reference?: string;
}

export interface IOrder {
  id: string;
  invoiceNumber: string;
  invoiceNo?: string;
  branchId: string;
  branchName?: string;
  branchCode?: string;
  branchAddress?: string | null;
  branchPhone?: string | null;
  channel: OrderChannel;
  status: OrderStatus;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  cashierName?: string | null;
  items: IOrderItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount?: number;
  deliveryCharge?: number;
  grandTotal: number;
  paidAmount: number;
  changeAmount?: number;
  dueAmount?: number;
  paymentMethod?: string;
  payments?: IOrderPayment[];
  paymentDetails?: Record<string, unknown> | null;
  shippingInfo?: {
    recipientName: string;
    phone: string;
    address: string;
    city?: string;
    courierNote?: string;
  } | null;
  note?: string | null;
  createdAt: string;
}

export interface IPosCheckoutDto {
  clientOrderId?: string;
  branchId: string;
  customerId?: string;
  customerPhone?: string;
  customerName?: string;
  items: Array<{
    variantId: string;
    quantity: number;
    unitPrice?: number;
    discount?: number;
  }>;
  discountAmount?: number;
  couponCode?: string;
  taxAmount?: number;
  paymentMethod: PaymentMethod;
  paidAmount?: number;
  paymentDetails?: IPaymentDetailDto[];
  note?: string;
}

export interface IOnlineCheckoutDto {
  branchId?: string;
  customerPhone: string;
  customerName: string;
  customerEmail?: string;
  items: Array<{
    variantId: string;
    quantity: number;
    unitPrice?: number;
    discount?: number;
  }>;
  discountAmount?: number;
  couponCode?: string;
  taxAmount?: number;
  deliveryCharge?: number;
  paymentMethod?: string;
  paidAmount?: number;
  paymentDetails?: IPaymentDetailDto[];
  shippingInfo: {
    recipientName: string;
    phone: string;
    address: string;
    city?: string;
    courierNote?: string;
  };
  note?: string;
}

export const getOrdersAction = async (params?: {
  branchId?: string;
  channel?: string;
  status?: string;
  date?: string;
  search?: string;
}): Promise<IApiResponse<IOrder[]>> => {
  const query = new URLSearchParams();
  if (params?.branchId && params.branchId !== "ALL") {
    query.set("branchId", params.branchId);
  }
  if (params?.channel && params.channel !== "ALL") {
    query.set("channel", params.channel);
  }
  if (params?.status && params.status !== "ALL") {
    query.set("status", params.status);
  }
  if (params?.date) query.set("date", params.date);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  const qs = query.toString();
  const res = await serverFetch.get(`/orders${qs ? `?${qs}` : ""}`);
  const parsed = await parseApiResponse<IOrder[]>(res);
  if (parsed.success && Array.isArray(parsed.data)) {
    parsed.data = parsed.data.map(normalizeOrderInvoice);
  }
  return parsed;
};

function normalizeOrderItem(raw: IOrderItem & Record<string, unknown>): IOrderItem {
  const variant = raw.variant as
    | {
        sku?: string;
        size?: string | null;
        color?: string | null;
        attributes?: { size?: string; color?: string };
        product?: { name?: string };
      }
    | undefined;
  const productName =
    raw.productName ||
    (typeof raw.name === "string" ? raw.name : "") ||
    variant?.product?.name ||
    "Item";
  const sku = raw.sku || variant?.sku || "";
  const size = raw.size ?? variant?.attributes?.size ?? variant?.size ?? null;
  const color =
    raw.color ?? variant?.attributes?.color ?? variant?.color ?? null;
  const quantity = Number(raw.quantity ?? 1);
  const unitPrice = Number(raw.unitPrice ?? raw.price ?? 0);
  const totalPrice = Number(raw.totalPrice ?? unitPrice * quantity);
  return {
    ...raw,
    productName,
    sku,
    size,
    color,
    quantity,
    unitPrice,
    totalPrice,
  };
}

function normalizeOrderInvoice(order: IOrder): IOrder {
  const raw = order as IOrder & { orderItems?: IOrderItem[] };
  const resolved = order.invoiceNumber || order.invoiceNo || order.id;
  const rawItems =
    Array.isArray(order.items) && order.items.length > 0
      ? order.items
      : Array.isArray(raw.orderItems)
        ? raw.orderItems
        : [];
  const items = rawItems.map((it) =>
    normalizeOrderItem(it as IOrderItem & Record<string, unknown>)
  );
  return {
    ...order,
    invoiceNumber: resolved,
    items,
  };
}

export const getOrderByIdAction = async (
  orderId: string
): Promise<IApiResponse<IOrder>> => {
  if (!orderId?.trim()) {
    return { success: false, message: "Order ID is required" };
  }
  const res = await serverFetch.get(
    `/orders/${encodeURIComponent(orderId.trim())}`
  );
  const parsed = await parseApiResponse<IOrder>(res);
  if (parsed.success && parsed.data) {
    parsed.data = normalizeOrderInvoice(parsed.data);
  }
  return parsed;
};

export const getOrderByInvoiceAction = async (
  invoiceNo: string
): Promise<IApiResponse<IOrder>> => {
  if (!invoiceNo?.trim()) {
    return { success: false, message: "Invoice number is required" };
  }
  const res = await serverFetch.get(
    `/orders/invoice/${encodeURIComponent(invoiceNo.trim())}`
  );
  const parsed = await parseApiResponse<IOrder>(res);
  if (parsed.success && parsed.data) {
    parsed.data = normalizeOrderInvoice(parsed.data);
  }
  return parsed;
};

export const posCheckoutAction = async (
  payload: IPosCheckoutDto
): Promise<IApiResponse<IOrder>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/orders/pos/checkout", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IOrder>(res);
  if (parsed.success) {
    if (parsed.data) {
      parsed.data = normalizeOrderInvoice(parsed.data);
    }
    revalidatePath("/dashboard/orders");
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard/customers");
  }
  return parsed;
};

export const onlineCheckoutAction = async (
  payload: IOnlineCheckoutDto
): Promise<IApiResponse<IOrder>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post("/orders/online", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IOrder>(res);
  if (parsed.success) {
    if (parsed.data) {
      parsed.data = normalizeOrderInvoice(parsed.data);
    }
    revalidatePath("/dashboard/orders");
    revalidatePath("/dashboard/inventory");
    revalidatePath("/shop");
  }
  return parsed;
};

export const updateOrderStatusAction = async (
  orderId: string,
  payload: { status: OrderStatus; note?: string }
): Promise<IApiResponse<IOrder>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.patch(`/orders/${orderId}/status`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IOrder>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/orders");
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/customers");
  }
  return parsed;
};

export type ReturnCondition = "RESELLABLE" | "DAMAGED";

export interface IExchangeReturnItemDto {
  orderItemId: string;
  variantId: string;
  quantity: number;
  condition: ReturnCondition;
  reason?: string;
}

export interface IExchangeReplacementItemDto {
  variantId: string;
  quantity: number;
}

export interface IOrderExchangeDto {
  branchId: string;
  returnItems: IExchangeReturnItemDto[];
  replacementItems?: IExchangeReplacementItemDto[];
  paymentMethod?: PaymentMethod;
  note?: string;
}

export interface IOrderExchangeResult {
  id?: string;
  exchangeNumber?: string;
  exchangeInvoiceNumber?: string;
  invoiceNumber?: string;
  order?: IOrder;
  returnedTotal?: number;
  replacementTotal?: number;
  netDifference?: number;
  paidAmount?: number;
  refundAmount?: number;
  paymentMethod?: string;
  refundMethod?: string;
  createdAt?: string;
}

export const exchangeOrderAction = async (
  orderId: string,
  payload: IOrderExchangeDto
): Promise<IApiResponse<IOrderExchangeResult>> => {
  const body = cleanPayload(payload as unknown as Record<string, unknown>);
  const res = await serverFetch.post(`/orders/${orderId}/exchange`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseApiResponse<IOrderExchangeResult>(res);
  if (parsed.success) {
    revalidatePath("/dashboard/orders");
    revalidatePath("/dashboard/inventory");
    revalidatePath("/dashboard/products");
    revalidatePath("/dashboard/customers");
    revalidatePath("/pos");
  }
  return parsed;
};

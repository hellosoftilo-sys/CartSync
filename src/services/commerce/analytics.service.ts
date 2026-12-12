"use server";

import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "../core/api.types";
import type { OrderChannel, OrderStatus } from "./order.service";

export type AnalyticsRange = "today" | "7d" | "30d";

export interface IAnalyticsKpis {
  combinedRevenue: number;
  posRevenue: number;
  onlineRevenue: number;
  grossProfit: number;
  totalOrdersCount: number;
  posOrdersCount: number;
  onlineOrdersCount: number;
  pendingOnlineOrdersCount: number;
  lowStockItemsCount: number;
  totalCustomerDue: number;
}

export interface IDailySalesPoint {
  date: string;
  pos: number;
  online: number;
}

export interface ITopSellingVariant {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  unitsSold: number;
  revenue: number;
}

export interface IRecentAnalyticsOrder {
  id: string;
  invoiceNumber: string;
  channel: OrderChannel;
  status: OrderStatus;
  grandTotal: number | string;
  createdAt: string;
  branch?: {
    id: string;
    name: string;
    code: string;
  } | null;
  customer?: {
    id: string;
    name: string;
    phone: string;
  } | null;
  _count?: {
    items: number;
  };
}

export interface ILowStockAlertItem {
  id: string;
  branchId: string;
  variantId: string;
  stockQty: number;
  lowStockAlert: number;
  branch?: {
    id: string;
    name: string;
    code: string;
    type?: string;
  } | null;
  variant?: {
    id: string;
    sku: string;
    name: string;
    size?: string | null;
    color?: string | null;
    product?: {
      id: string;
      name: string;
      slug: string;
      thumbnailUrl?: string | null;
    } | null;
  } | null;
}

export interface IAnalyticsOverview {
  kpis: IAnalyticsKpis;
  dailySalesTrend: IDailySalesPoint[];
  topSellingVariants: ITopSellingVariant[];
  recentOrders: IRecentAnalyticsOrder[];
  lowStockItems: ILowStockAlertItem[];
}

export const getAnalyticsOverviewAction = async (params?: {
  branchId?: string;
  range?: AnalyticsRange;
}): Promise<IApiResponse<IAnalyticsOverview>> => {
  const searchParams = new URLSearchParams();

  if (params?.branchId && params.branchId !== "ALL") {
    searchParams.set("branchId", params.branchId);
  }

  searchParams.set("range", params?.range ?? "7d");

  const query = searchParams.toString();
  const res = await serverFetch.get(`/analytics/overview?${query}`);
  return parseApiResponse<IAnalyticsOverview>(res);
};

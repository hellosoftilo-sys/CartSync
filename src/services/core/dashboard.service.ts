"use server";

import { serverFetch } from "../../lib/serverFetch";
import { parseApiResponse, type IApiResponse } from "./api.types";

export interface IDashboardStat {
  id: string;
  label: string;
  value: string | number;
  change?: string;
  trend?: "up" | "down" | "neutral";
  icon?: "Users" | "ShieldCheck" | "Activity" | "TrendingUp";
}

export const getDashboardStats = async (
  scope: "admin" | "user"
): Promise<IApiResponse<IDashboardStat[]>> => {
  const res = await serverFetch.get(`/dashboard/stats?scope=${scope}`);
  return parseApiResponse<IDashboardStat[]>(res);
};

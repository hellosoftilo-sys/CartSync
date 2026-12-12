"use server";

import { queryStringFormatter } from "../../lib/formatters";
import { serverFetch } from "../../lib/serverFetch";
import type { IAuditLog, IGetAuditLogsParams } from "../../types/audit.types";
import { parseApiResponse, type IApiResponse } from "./api.types";

export const getAuditLogs = async (
  params: IGetAuditLogsParams = {}
): Promise<IApiResponse<IAuditLog[]>> => {
  const qs = queryStringFormatter({
    page: params.page !== undefined ? String(params.page) : undefined,
    limit: params.limit !== undefined ? String(params.limit) : undefined,
    searchTerm: params.searchTerm || undefined,
    action: params.action || undefined,
    entity: params.entity || undefined,
    method: params.method || undefined,
  });

  const endpoint = qs ? `/api/v1/audit-logs?${qs}` : "/api/v1/audit-logs";
  const res = await serverFetch.get(endpoint);
  return parseApiResponse<IAuditLog[]>(res);
};

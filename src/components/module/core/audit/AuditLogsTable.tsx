"use client";

import React, { useCallback, useState } from "react";
import { Eye } from "lucide-react";
import { formatDateTime } from "../../../../lib/formatters";
import { getAuditLogs } from "../../../../services/core/audit.service";
import type { IAuditLog } from "../../../../types/audit.types";
import { FormSelect, type ISelectOption } from "../../../common/form/FormSelect";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";
import { AuditDiffModal } from "./AuditDiffModal";

export interface AuditLogsTableProps {
  initialLogs?: IAuditLog[];
  initialTotal?: number;
}

const METHOD_OPTIONS: ISelectOption[] = [
  { label: "All Methods", value: "" },
  { label: "POST", value: "POST" },
  { label: "PATCH", value: "PATCH" },
  { label: "PUT", value: "PUT" },
  { label: "DELETE", value: "DELETE" },
];

const ACTION_OPTIONS: ISelectOption[] = [
  { label: "All Actions", value: "" },
  { label: "CREATE", value: "CREATE" },
  { label: "UPDATE", value: "UPDATE" },
  { label: "DELETE", value: "DELETE" },
  { label: "LOGIN", value: "LOGIN" },
  { label: "LOGOUT", value: "LOGOUT" },
];

const METHOD_BADGE: Record<string, string> = {
  POST: "bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-950/50 dark:text-blue-300",
  PATCH:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300",
  PUT: "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/50 dark:text-indigo-300",
  DELETE:
    "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-950/50 dark:text-red-300",
};

const getStatusBadge = (code: number): string => {
  if (code >= 500) {
    return "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-950/50 dark:text-red-300";
  }
  if (code >= 400) {
    return "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300";
  }
  return "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300";
};

export function AuditLogsTable({
  initialLogs = [],
  initialTotal = 0,
}: AuditLogsTableProps) {
  const [logs, setLogs] = useState<IAuditLog[]>(initialLogs);
  const [total, setTotal] = useState<number>(initialTotal);
  const [page, setPage] = useState(1);
  const [limit] = useState(15);
  const [searchTerm, setSearchTerm] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<IAuditLog | null>(null);

  const fetchLogs = useCallback(
    async (overrides?: {
      page?: number;
      searchTerm?: string;
      method?: string;
      action?: string;
    }) => {
      const nextPage = overrides?.page ?? page;
      const nextSearch = overrides?.searchTerm ?? searchTerm;
      const nextMethod = overrides?.method ?? methodFilter;
      const nextAction = overrides?.action ?? actionFilter;

      setIsLoading(true);
      setError(null);
      try {
        const res = await getAuditLogs({
          page: nextPage,
          limit,
          searchTerm: nextSearch,
          method: nextMethod,
          action: nextAction,
        });

        if (res.success && Array.isArray(res.data)) {
          setLogs(res.data);
          setTotal(res.meta?.total ?? res.data.length);
        } else if (!res.success) {
          setError(res.message || "Failed to load activity logs.");
        }
      } finally {
        setIsLoading(false);
      }
    },
    [page, limit, searchTerm, methodFilter, actionFilter]
  );

  const columns: IDataTableColumn<IAuditLog>[] = [
    {
      header: "Actor",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900 dark:text-slate-100">
            {row.actor?.name || row.actorEmail || "System"}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {row.actor?.email || row.actorEmail || "—"}
            {row.actor?.role ? ` · ${row.actor.role}` : ""}
          </p>
        </div>
      ),
    },
    {
      header: "Action & Entity",
      cell: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {row.action}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {row.entity}
            {row.entityId ? ` (#${row.entityId.slice(0, 8)})` : ""}
          </p>
        </div>
      ),
    },
    {
      header: "Request",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ring-1 ring-inset ${
              METHOD_BADGE[row.method] ??
              "bg-slate-100 text-slate-700 ring-slate-600/20 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {row.method}
          </span>
          <span className="max-w-[180px] truncate font-mono text-xs text-slate-600 dark:text-slate-300">
            {row.path}
          </span>
        </div>
      ),
    },
    {
      header: "Status",
      cell: (row) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ring-1 ring-inset ${getStatusBadge(
            row.statusCode
          )}`}
        >
          {row.statusCode}
        </span>
      ),
    },
    {
      header: "IP Address",
      cell: (row) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {row.ipAddress || "—"}
        </span>
      ),
    },
    {
      header: "Timestamp",
      cell: (row) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {row.createdAt ? formatDateTime(row.createdAt) : "—"}
        </span>
      ),
    },
    {
      header: "Payload",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => (
        <button
          type="button"
          onClick={() => setSelectedLog(row)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Inspect Diff
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <DataTable
        data={logs}
        columns={columns}
        getRowKey={(row) => row.id}
        isLoading={isLoading}
        searchValue={searchTerm}
        onSearchChange={(term) => {
          setPage(1);
          setSearchTerm(term);
          fetchLogs({ page: 1, searchTerm: term });
        }}
        searchPlaceholder="Search actor, entity, path..."
        page={page}
        limit={limit}
        total={total}
        onPageChange={(nextPage) => {
          setPage(nextPage);
          fetchLogs({ page: nextPage });
        }}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <FormSelect
              aria-label="Filter by HTTP method"
              value={methodFilter}
              onChange={(e) => {
                const nextMethod = e.target.value;
                setPage(1);
                setMethodFilter(nextMethod);
                fetchLogs({ page: 1, method: nextMethod });
              }}
              options={METHOD_OPTIONS}
              containerClassName="w-36"
            />
            <FormSelect
              aria-label="Filter by action"
              value={actionFilter}
              onChange={(e) => {
                const nextAction = e.target.value;
                setPage(1);
                setActionFilter(nextAction);
                fetchLogs({ page: 1, action: nextAction });
              }}
              options={ACTION_OPTIONS}
              containerClassName="w-36"
            />
          </div>
        }
        emptyTitle="No activity logs found"
        emptyDescription="State-changing requests will appear here once recorded by the backend."
      />

      <AuditDiffModal log={selectedLog} onClose={() => setSelectedLog(null)} />
    </div>
  );
}

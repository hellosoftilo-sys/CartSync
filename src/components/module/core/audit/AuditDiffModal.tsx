"use client";

import React, { useEffect } from "react";
import { FileCode2, X } from "lucide-react";
import { formatDateTime } from "../../../../lib/formatters";
import type { IAuditLog } from "../../../../types/audit.types";

export interface AuditDiffModalProps {
  log: IAuditLog | null;
  onClose: () => void;
}

const formatJson = (data: Record<string, unknown> | null | undefined): string => {
  if (!data || Object.keys(data).length === 0) {
    return "null";
  }
  return JSON.stringify(data, null, 2);
};

export function AuditDiffModal({ log, onClose }: AuditDiffModalProps) {
  useEffect(() => {
    if (!log) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [log, onClose]);

  if (!log) return null;

  const actorDisplay =
    log.actor?.name || log.actor?.email || log.actorEmail || "System / Anonymous";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-diff-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <FileCode2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="audit-diff-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {log.action} · {log.entity}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {log.method} {log.path} · Status {log.statusCode} ·{" "}
                {formatDateTime(log.createdAt)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Request Metadata */}
          <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <dt className="font-medium text-slate-500 dark:text-slate-400">
                Actor
              </dt>
              <dd className="mt-0.5 truncate font-semibold text-slate-900 dark:text-slate-100">
                {actorDisplay}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500 dark:text-slate-400">
                Entity ID
              </dt>
              <dd className="mt-0.5 truncate font-mono text-slate-800 dark:text-slate-200">
                {log.entityId || "—"}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500 dark:text-slate-400">
                IP Address
              </dt>
              <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                {log.ipAddress || "—"}
              </dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="font-medium text-slate-500 dark:text-slate-400">
                User Agent
              </dt>
              <dd className="mt-0.5 break-all text-slate-700 dark:text-slate-300">
                {log.userAgent || "—"}
              </dd>
            </div>
          </dl>

          {/* JSON Payload Diff */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                Previous State (oldData)
              </div>
              <pre className="max-h-72 overflow-auto bg-white p-3.5 font-mono text-xs text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                {formatJson(log.oldData)}
              </pre>
            </div>

            <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                New Payload (newData)
              </div>
              <pre className="max-h-72 overflow-auto bg-white p-3.5 font-mono text-xs text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                {formatJson(log.newData)}
              </pre>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 px-6 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

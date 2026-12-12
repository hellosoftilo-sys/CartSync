"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  HardDrive,
  Info,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import {
  createManualBackup,
  getBackupDownloadUrl,
  getBackups,
  restoreBackup,
} from "../../../../services/core/system.service";
import type { IBackupFile } from "../../../../types/system.types";
import { ConfirmModal } from "../../../common/feedback/ConfirmModal";
import { SubmitButton } from "../../../common/form/SubmitButton";

export interface BackupManagerProps {
  initialBackups?: IBackupFile[];
}

const formatCreatedAt = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

const formatBackupSize = (backup: IBackupFile): string => {
  const mb =
    backup.sizeMb ??
    backup.sizeMB ??
    (typeof backup.sizeBytes === "number"
      ? backup.sizeBytes / (1024 * 1024)
      : 0);
  if (!Number.isFinite(mb) || mb <= 0) {
    if (typeof backup.sizeBytes === "number" && backup.sizeBytes > 0) {
      return `${(backup.sizeBytes / 1024).toFixed(1)} KB`;
    }
    return "0.00 MB";
  }
  return `${mb.toFixed(2)} MB`;
};

export function BackupManager({ initialBackups = [] }: BackupManagerProps) {
  const [backups, setBackups] = useState<IBackupFile[]>(initialBackups);
  const [isCreating, setIsCreating] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<IBackupFile | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const reloadBackups = async () => {
    const res = await getBackups();
    if (res.success && Array.isArray(res.data)) {
      setBackups(res.data);
    }
  };

  const handleCreateBackup = async () => {
    setIsCreating(true);
    setFeedback(null);
    try {
      const res = await createManualBackup();
      if (res.success) {
        await reloadBackups();
        setFeedback({
          type: "success",
          text: res.data?.filename
            ? `Snapshot "${res.data.filename}" created successfully.`
            : res.message || "Database backup created successfully.",
        });
      } else {
        setFeedback({
          type: "error",
          text: res.message || "Failed to create database backup.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "An unexpected error occurred while creating the backup.",
      });
    } finally {
      setIsCreating(false);
    }
  };

  const downloadBackup = async (filename: string) => {
    setDownloadingFile(filename);
    setFeedback(null);
    try {
      const url = await getBackupDownloadUrl(filename);
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) {
        let message = "Failed to download backup file.";
        try {
          const errJson = (await response.json()) as { message?: string };
          if (errJson?.message) message = errJson.message;
        } catch {
          // ignore non-JSON error body
        }
        setFeedback({ type: "error", text: message });
        return;
      }

      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(objectUrl);
    } catch {
      setFeedback({
        type: "error",
        text: "Unable to download backup file. Please try again.",
      });
    } finally {
      setDownloadingFile(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setIsRestoring(true);
    setFeedback(null);
    try {
      const res = await restoreBackup(restoreTarget.filename);
      if (res.success) {
        await reloadBackups();
        setFeedback({
          type: "success",
          text:
            res.message ||
            `Database restored from "${restoreTarget.filename}".`,
        });
        setRestoreTarget(null);
      } else {
        setFeedback({
          type: "error",
          text: res.message || "Failed to restore database from backup.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "An unexpected error occurred while restoring the backup.",
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const isBusy = isCreating || isRestoring;

  return (
    <section
      aria-labelledby="backup-manager-heading"
      className="rounded-xl border border-border bg-surface shadow-xs"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <HardDrive
              className="h-5 w-5 text-[var(--color-primary)]"
              aria-hidden="true"
            />
            <h3
              id="backup-manager-heading"
              className="text-base font-semibold text-foreground"
            >
              Database Backups &amp; Snapshots
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Create on-demand `.json.gz` snapshots, download archives, or restore
            a previous state.
          </p>
        </div>

        <SubmitButton
          type="button"
          onClick={handleCreateBackup}
          isLoading={isCreating}
          disabled={isBusy}
          loadingText="Creating Backup..."
        >
          <DatabaseBackup className="h-4 w-4" aria-hidden="true" />
          <span>Create Backup Now</span>
        </SubmitButton>
      </div>

      {/* Retention Info Banner */}
      <div className="border-b border-border bg-surface-elevated/60 px-5 py-3">
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <Info
            className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
            aria-hidden="true"
          />
          <span>
            Automated daily backups run at <strong>3:00 AM</strong> with a{" "}
            <strong>7-day retention policy</strong>.
          </span>
        </div>
      </div>

      {/* Toast Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`mx-5 mt-4 flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Backups Table */}
      <div className="overflow-x-auto p-5">
        {backups.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-12 text-center">
            <DatabaseBackup
              className="h-8 w-8 text-muted-foreground/60"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-medium text-foreground">
              No backup snapshots found
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click &ldquo;Create Backup Now&rdquo; to generate your first
              snapshot.
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[580px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="pb-3 pr-4">Filename</th>
                <th className="pb-3 pr-4">Created At</th>
                <th className="pb-3 pr-4">Size</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {backups.map((backup) => {
                const isDownloading = downloadingFile === backup.filename;

                return (
                  <tr
                    key={backup.filename}
                    className="transition-colors hover:bg-surface-elevated/40"
                  >
                    <td className="py-3.5 pr-4 font-mono text-xs font-medium text-foreground">
                      <div className="flex items-center gap-2">
                        <span className="truncate">{backup.filename}</span>
                        {backup.type && (
                          <span className="rounded bg-muted px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase text-muted-foreground">
                            {backup.type}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-muted-foreground">
                      {formatCreatedAt(backup.createdAt)}
                    </td>
                    <td className="py-3.5 pr-4 text-xs font-medium text-foreground">
                      {formatBackupSize(backup)}
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => downloadBackup(backup.filename)}
                          disabled={isDownloading || isBusy}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isDownloading ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Download
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          <span>Download</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setRestoreTarget(backup)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
                        >
                          <RotateCcw
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Restore</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Restore Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(restoreTarget)}
        title={`Restore "${restoreTarget?.filename ?? ""}"?`}
        description="Existing database records will be replaced by this snapshot. Ensure no active transactions are running."
        confirmLabel="Restore Database"
        variant="danger"
        isLoading={isRestoring}
        onConfirm={handleConfirmRestore}
        onClose={() => {
          if (!isRestoring) setRestoreTarget(null);
        }}
      />
    </section>
  );
}

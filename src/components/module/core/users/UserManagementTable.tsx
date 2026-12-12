"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, CheckCircle2, Mail, ShieldCheck, UserPlus } from "lucide-react";
import { formatDateTime, getInitials } from "../../../../lib/formatters";
import {
  getUsersList,
  resendInviteAction,
  updateUserRoleAction,
  updateUserStatusAction,
} from "../../../../services/core/user.service";
import { IUserRole, IUserStatus, type IUser } from "../../../../types/user";
import { ConfirmModal } from "../../../common/feedback/ConfirmModal";
import { FormSelect, type ISelectOption } from "../../../common/form/FormSelect";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";
import { InviteUserModal } from "./InviteUserModal";
import { UserAccessModal } from "./UserAccessModal";

export interface UserManagementTableProps {
  currentUserId: string;
  currentUserRole: IUserRole;
  initialUsers?: IUser[];
  initialTotal?: number;
}

type PendingAction =
  | { type: "role"; user: IUser; nextRole: IUserRole }
  | { type: "status"; user: IUser; nextStatus: IUserStatus };

const STATUS_BADGE: Record<IUserStatus, string> = {
  [IUserStatus.ACTIVE]:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300",
  [IUserStatus.PENDING]:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300",
  [IUserStatus.INACTIVE]:
    "bg-slate-100 text-slate-700 ring-slate-600/20 dark:bg-slate-800 dark:text-slate-300",
  [IUserStatus.BLOCKED]:
    "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-950/50 dark:text-red-300",
};

const ROLE_FILTER_OPTIONS: ISelectOption[] = [
  { label: "All Roles", value: "" },
  { label: "Super Admin", value: IUserRole.SUPER_ADMIN },
  { label: "Admin", value: IUserRole.ADMIN },
  { label: "User", value: IUserRole.USER },
];

const STATUS_FILTER_OPTIONS: ISelectOption[] = [
  { label: "All Statuses", value: "" },
  { label: "Active", value: IUserStatus.ACTIVE },
  { label: "Pending", value: IUserStatus.PENDING },
  { label: "Inactive", value: IUserStatus.INACTIVE },
  { label: "Blocked", value: IUserStatus.BLOCKED },
];

export function UserManagementTable({
  currentUserId,
  currentUserRole,
  initialUsers = [],
  initialTotal = 0,
}: UserManagementTableProps) {
  const [users, setUsers] = useState<IUser[]>(initialUsers);
  const [total, setTotal] = useState<number>(initialTotal);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<IUserRole | "">("");
  const [statusFilter, setStatusFilter] = useState<IUserStatus | "">("");
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [accessUser, setAccessUser] = useState<IUser | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [resendingUserId, setResendingUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const fetchUsers = useCallback(
    async (overrides?: {
      page?: number;
      searchTerm?: string;
      role?: IUserRole | "";
      status?: IUserStatus | "";
    }) => {
      const nextPage = overrides?.page ?? page;
      const nextSearch = overrides?.searchTerm ?? searchTerm;
      const nextRole = overrides?.role ?? roleFilter;
      const nextStatus = overrides?.status ?? statusFilter;

      setIsLoading(true);
      try {
        const res = await getUsersList({
          page: nextPage,
          limit,
          searchTerm: nextSearch,
          role: nextRole,
          status: nextStatus,
        });

        if (res.success && Array.isArray(res.data)) {
          setUsers(res.data);
          setTotal(res.meta?.total ?? res.data.length);
        } else if (!res.success) {
          setFeedback({ type: "error", text: res.message });
        }
      } finally {
        setIsLoading(false);
      }
    },
    [page, limit, searchTerm, roleFilter, statusFilter]
  );

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setIsMutating(true);
    setFeedback(null);

    try {
      const res =
        pendingAction.type === "role"
          ? await updateUserRoleAction(pendingAction.user.id, pendingAction.nextRole)
          : await updateUserStatusAction(
              pendingAction.user.id,
              pendingAction.nextStatus
            );

      if (!res.success) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      setFeedback({
        type: "success",
        text:
          pendingAction.type === "role"
            ? `Updated ${pendingAction.user.name}'s role to ${pendingAction.nextRole}.`
            : `${pendingAction.user.name} is now ${pendingAction.nextStatus}.`,
      });
      setPendingAction(null);
      await fetchUsers();
    } finally {
      setIsMutating(false);
    }
  };

  const handleResendInvite = async (user: IUser) => {
    setResendingUserId(user.id);
    setFeedback(null);
    try {
      const res = await resendInviteAction(user.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.message || `Failed to resend invite to ${user.email}.`,
        });
        return;
      }
      setFeedback({
        type: "success",
        text: res.message || `Invitation resent to ${user.email}.`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: `Unable to resend invite to ${user.email}.`,
      });
    } finally {
      setResendingUserId(null);
    }
  };

  const roleAssignOptions = useMemo<ISelectOption[]>(
    () => [
      { label: "User", value: IUserRole.USER },
      { label: "Admin", value: IUserRole.ADMIN },
      ...(currentUserRole === IUserRole.SUPER_ADMIN
        ? [{ label: "Super Admin", value: IUserRole.SUPER_ADMIN }]
        : []),
    ],
    [currentUserRole]
  );

  const columns: IDataTableColumn<IUser>[] = [
    {
      header: "User",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--color-primary)" }}
          >
            {getInitials(row.name || row.email)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
              {row.name}
              {row.id === currentUserId && (
                <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                  (You)
                </span>
              )}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {row.email}
            </p>
          </div>
        </div>
      ),
    },
    {
      header: "Role",
      cell: (row) => {
        if (row.status === IUserStatus.PENDING) {
          const isResending = resendingUserId === row.id;
          return (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isResending}
                onClick={() => handleResendInvite(row)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100/70 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
              >
                <Mail className="h-3.5 w-3.5" />
                {isResending ? "Sending..." : "Resend Invite"}
              </button>
            </div>
          );
        }

        const isSelf = row.id === currentUserId;
        const isProtectedSuperAdmin =
          row.role === IUserRole.SUPER_ADMIN &&
          currentUserRole !== IUserRole.SUPER_ADMIN;

        return (
          <select
            aria-label={`Role for ${row.name}`}
            value={row.role}
            disabled={isSelf || isProtectedSuperAdmin}
            onChange={(e) => {
              const nextRole = e.target.value as IUserRole;
              if (nextRole !== row.role) {
                setPendingAction({ type: "role", user: row, nextRole });
              }
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-[var(--color-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            {roleAssignOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      header: "Status",
      cell: (row) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
            STATUS_BADGE[row.status] ?? STATUS_BADGE[IUserStatus.INACTIVE]
          }`}
        >
          {row.status}
        </span>
      ),
    },
    {
      header: "Joined",
      cell: (row) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {row.createdAt ? formatDateTime(row.createdAt) : "—"}
        </span>
      ),
    },
    {
      header: "Actions",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => {
        if (row.status === IUserStatus.PENDING) {
          const isResending = resendingUserId === row.id;
          return (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isResending}
                onClick={() => handleResendInvite(row)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100/70 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
              >
                <Mail className="h-3.5 w-3.5" />
                {isResending ? "Sending..." : "Resend Invite"}
              </button>
            </div>
          );
        }

        const isSelf = row.id === currentUserId;
        const isProtectedSuperAdmin =
          row.role === IUserRole.SUPER_ADMIN &&
          currentUserRole !== IUserRole.SUPER_ADMIN;
        const isBlocked = row.status === IUserStatus.BLOCKED;
        const nextStatus = isBlocked ? IUserStatus.ACTIVE : IUserStatus.BLOCKED;

        return (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isProtectedSuperAdmin}
              onClick={() => setAccessUser(row)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Manage Access
            </button>

            <button
              type="button"
              disabled={isSelf}
              onClick={() =>
                setPendingAction({ type: "status", user: row, nextStatus })
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                isBlocked
                  ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                  : "border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
              }`}
            >
              {isBlocked ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Activate
                </>
              ) : (
                <>
                  <Ban className="h-3.5 w-3.5" />
                  Block
                </>
              )}
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <DataTable
        data={users}
        columns={columns}
        getRowKey={(row) => row.id}
        isLoading={isLoading}
        searchValue={searchTerm}
        onSearchChange={(term) => {
          setPage(1);
          setSearchTerm(term);
          fetchUsers({ page: 1, searchTerm: term });
        }}
        searchPlaceholder="Search by name or email..."
        page={page}
        limit={limit}
        total={total}
        onPageChange={(nextPage) => {
          setPage(nextPage);
          fetchUsers({ page: nextPage });
        }}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <FormSelect
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                const nextRole = e.target.value as IUserRole | "";
                setPage(1);
                setRoleFilter(nextRole);
                fetchUsers({ page: 1, role: nextRole });
              }}
              options={ROLE_FILTER_OPTIONS}
              containerClassName="w-36"
            />
            <FormSelect
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                const nextStatus = e.target.value as IUserStatus | "";
                setPage(1);
                setStatusFilter(nextStatus);
                fetchUsers({ page: 1, status: nextStatus });
              }}
              options={STATUS_FILTER_OPTIONS}
              containerClassName="w-36"
            />
          </div>
        }
        toolbarActions={
          <button
            type="button"
            onClick={() => setIsInviteOpen(true)}
            style={{ backgroundColor: "var(--color-primary)" }}
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
          >
            <UserPlus className="h-4 w-4" />
            Invite User
          </button>
        }
        emptyTitle="No users found"
        emptyDescription="Invite a new user or adjust your search and filters."
      />

      <InviteUserModal
        isOpen={isInviteOpen}
        currentUserRole={currentUserRole}
        onClose={() => setIsInviteOpen(false)}
        onSuccess={() => {
          setFeedback({
            type: "success",
            text: "User invited successfully.",
          });
          fetchUsers();
        }}
      />

      <UserAccessModal
        isOpen={Boolean(accessUser)}
        user={accessUser}
        currentUserId={currentUserId}
        onClose={() => setAccessUser(null)}
        onSuccess={(message) => {
          setFeedback({ type: "success", text: message });
          fetchUsers();
        }}
      />

      <ConfirmModal
        isOpen={Boolean(pendingAction)}
        isLoading={isMutating}
        variant={
          pendingAction?.type === "status" &&
          pendingAction.nextStatus === IUserStatus.BLOCKED
            ? "danger"
            : "primary"
        }
        title={
          pendingAction?.type === "role"
            ? "Change User Role"
            : pendingAction?.nextStatus === IUserStatus.BLOCKED
            ? "Block User Account"
            : "Activate User Account"
        }
        description={
          pendingAction?.type === "role"
            ? `Are you sure you want to change ${pendingAction.user.name}'s role to ${pendingAction.nextRole}?`
            : pendingAction?.nextStatus === IUserStatus.BLOCKED
            ? `Blocking ${pendingAction?.user.name} will immediately revoke their access to the platform.`
            : `Restore active access for ${pendingAction?.user.name}?`
        }
        confirmLabel={
          pendingAction?.type === "role"
            ? "Update Role"
            : pendingAction?.nextStatus === IUserStatus.BLOCKED
            ? "Block User"
            : "Activate User"
        }
        onConfirm={handleConfirmAction}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}

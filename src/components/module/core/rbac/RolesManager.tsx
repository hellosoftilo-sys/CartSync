"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Info,
  Lock,
  Plus,
  Save,
  Shield,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import {
  deleteRole,
  getRoles,
  setRolePermissions,
} from "../../../../services/core/rbac.service";
import type { ICustomRole, IPermission } from "../../../../types/rbac.types";
import { extractRolePermissionIds } from "../../../../lib/rbac-utils";
import { ConfirmModal } from "../../../common/feedback/ConfirmModal";
import { SubmitButton } from "../../../common/form/SubmitButton";
import { usePermission } from "../../../shared/PermissionProvider";
import { CreateRoleModal } from "./CreateRoleModal";

export interface RolesManagerProps {
  initialRoles?: ICustomRole[];
  initialPermissions?: IPermission[];
}

export function RolesManager({
  initialRoles = [],
  initialPermissions = [],
}: RolesManagerProps) {
  const { refreshPermissions } = usePermission();

  const [roles, setRoles] = useState<ICustomRole[]>(initialRoles);
  const [permissions] = useState<IPermission[]>(initialPermissions);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(
    initialRoles[0]?.id ?? null
  );
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<
    Set<string>
  >(() => extractRolePermissionIds(initialRoles[0], initialPermissions));

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState<ICustomRole | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId]
  );

  const isSuperAdminRole = selectedRole?.slug === "super-admin";

  const syncPermissionsForRole = (role: ICustomRole | null) => {
    setSelectedPermissionIds(extractRolePermissionIds(role, permissions));
  };

  const handleSelectRole = (role: ICustomRole) => {
    setSelectedRoleId(role.id);
    syncPermissionsForRole(role);
  };

  // Auto-dismiss feedback toast
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [feedback]);

  // Group auto-discovered permissions by module
  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, IPermission[]>();
    for (const perm of permissions) {
      const moduleName = perm.module || "General";
      const existing = groups.get(moduleName);
      if (existing) {
        existing.push(perm);
      } else {
        groups.set(moduleName, [perm]);
      }
    }
    return Array.from(groups.entries());
  }, [permissions]);

  const hasUnsavedChanges = useMemo(() => {
    if (!selectedRole || isSuperAdminRole) return false;
    const savedIds = extractRolePermissionIds(selectedRole, permissions);
    if (savedIds.size !== selectedPermissionIds.size) return true;
    for (const id of selectedPermissionIds) {
      if (!savedIds.has(id)) return true;
    }
    return false;
  }, [selectedRole, isSuperAdminRole, selectedPermissionIds, permissions]);

  const reloadRoles = async (selectId?: string) => {
    const res = await getRoles();
    if (res.success && Array.isArray(res.data)) {
      setRoles(res.data);
      const targetId =
        selectId ??
        (selectedRoleId && res.data.some((r) => r.id === selectedRoleId)
          ? selectedRoleId
          : res.data[0]?.id ?? null);
      setSelectedRoleId(targetId);
      const targetRole = res.data.find((r) => r.id === targetId) ?? null;
      syncPermissionsForRole(targetRole);
    }
  };

  const togglePermission = (permissionId: string) => {
    if (isSuperAdminRole) return;
    setSelectedPermissionIds((prev) => {
      const next = new Set(prev);
      if (next.has(permissionId)) {
        next.delete(permissionId);
      } else {
        next.add(permissionId);
      }
      return next;
    });
  };

  const toggleModuleAll = (modulePerms: IPermission[]) => {
    if (isSuperAdminRole) return;
    const allSelected = modulePerms.every((p) =>
      selectedPermissionIds.has(p.id)
    );
    setSelectedPermissionIds((prev) => {
      const next = new Set(prev);
      for (const perm of modulePerms) {
        if (allSelected) {
          next.delete(perm.id);
        } else {
          next.add(perm.id);
        }
      }
      return next;
    });
  };

  const handleSavePermissions = async () => {
    if (!selectedRole || isSuperAdminRole) return;
    setIsSaving(true);
    setFeedback(null);

    try {
      const permissionKeys = permissions
        .filter((perm) => selectedPermissionIds.has(perm.id))
        .map((perm) => perm.key);

      const res = await setRolePermissions(selectedRole.id, permissionKeys);

      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.message || "Failed to update role permissions.",
        });
        return;
      }

      await reloadRoles(selectedRole.id);
      await refreshPermissions();
      setFeedback({
        type: "success",
        text: `Permissions saved for "${selectedRole.name}".`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "An unexpected error occurred while saving permissions.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!roleToDelete) return;
    setIsDeleting(true);
    setFeedback(null);

    try {
      const res = await deleteRole(roleToDelete.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.message || "Failed to delete role.",
        });
        return;
      }

      const deletedName = roleToDelete.name;
      setRoleToDelete(null);
      await reloadRoles();
      setFeedback({
        type: "success",
        text: `Role "${deletedName}" deleted.`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "An unexpected error occurred while deleting the role.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Roles List */}
        <section className="lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Roles ({roles.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select a role to configure permissions
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                style={{ backgroundColor: "var(--color-primary)" }}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Role
              </button>
            </div>

            {roles.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No roles found. Create a custom role to get started.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {roles.map((role) => {
                  const isSelected = role.id === selectedRoleId;
                  const userCount = role._count?.users ?? 0;

                  return (
                    <li key={role.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectRole(role)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleSelectRole(role);
                          }
                        }}
                        className={`flex cursor-pointer items-start justify-between gap-3 px-4 py-3.5 transition-colors ${
                          isSelected
                            ? "bg-[var(--color-primary)]/8"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`truncate text-sm font-semibold ${
                                isSelected
                                  ? "text-[var(--color-primary)]"
                                  : "text-slate-900 dark:text-slate-100"
                              }`}
                            >
                              {role.name}
                            </span>

                            {role.isSystem && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                <Lock className="h-2.5 w-2.5" />
                                System
                              </span>
                            )}
                          </div>

                          {role.description && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                              {role.description}
                            </p>
                          )}

                          <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              <Users className="h-3 w-3" />
                              {userCount} {userCount === 1 ? "user" : "users"}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {role.slug}
                            </span>
                          </div>
                        </div>

                        {!role.isSystem && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRoleToDelete(role);
                            }}
                            aria-label={`Delete ${role.name}`}
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right Column: Auto-Discovered Feature Matrix */}
        <section className="lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {!selectedRole ? (
              <div className="flex flex-col items-center justify-center p-12 text-center">
                <Shield className="h-10 w-10 text-slate-300 dark:text-slate-700" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No role selected
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Choose a role from the left panel to view or edit its
                  permissions.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {selectedRole.name}
                      </h3>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {selectedRole.slug}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {isSuperAdminRole
                        ? "Full unrestricted platform access"
                        : `${selectedPermissionIds.size} of ${permissions.length} permissions enabled`}
                    </p>
                  </div>

                  <SubmitButton
                    type="button"
                    isLoading={isSaving}
                    loadingText="Saving..."
                    disabled={isSuperAdminRole || !hasUnsavedChanges}
                    onClick={handleSavePermissions}
                  >
                    <Save className="h-4 w-4" />
                    Save Permissions
                  </SubmitButton>
                </div>

                <div className="space-y-4 p-5">
                  {isSuperAdminRole && (
                    <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                      <Info className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-semibold">
                          Super Admin has full access
                        </p>
                        <p className="mt-0.5 text-blue-700 dark:text-blue-300/90">
                          The Super Admin system role automatically bypasses all
                          permission checks across every module and cannot be
                          edited.
                        </p>
                      </div>
                    </div>
                  )}

                  {groupedPermissions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      No permissions discovered yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {groupedPermissions.map(([moduleName, modulePerms]) => {
                        const selectedInModule = modulePerms.filter((p) =>
                          selectedPermissionIds.has(p.id)
                        ).length;
                        const allSelected =
                          modulePerms.length > 0 &&
                          selectedInModule === modulePerms.length;

                        return (
                          <div
                            key={moduleName}
                            className="rounded-lg border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40"
                          >
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                              <div className="flex items-center gap-2">
                                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {moduleName}
                                </h4>
                                <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  {isSuperAdminRole
                                    ? `${modulePerms.length}/${modulePerms.length}`
                                    : `${selectedInModule}/${modulePerms.length}`}
                                </span>
                              </div>

                              <label
                                className={`inline-flex items-center gap-2 text-xs font-medium ${
                                  isSuperAdminRole
                                    ? "cursor-not-allowed text-slate-400"
                                    : "cursor-pointer text-slate-700 dark:text-slate-300"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSuperAdminRole || allSelected}
                                  disabled={isSuperAdminRole}
                                  onChange={() => toggleModuleAll(modulePerms)}
                                  className="h-4 w-4 rounded border-slate-300 text-[var(--color-primary)] focus:ring-[var(--color-primary)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
                                />
                                Select All
                              </label>
                            </div>

                            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                              {modulePerms.map((perm) => {
                                const checked =
                                  isSuperAdminRole ||
                                  selectedPermissionIds.has(perm.id);

                                return (
                                  <label
                                    key={perm.id}
                                    className={`flex items-start gap-3 rounded-lg border p-3 transition-colors ${
                                      isSuperAdminRole
                                        ? "cursor-not-allowed border-slate-200 bg-white/60 opacity-75 dark:border-slate-800 dark:bg-slate-900/50"
                                        : checked
                                        ? "cursor-pointer border-[var(--color-primary)]/40 bg-white shadow-2xs dark:bg-slate-900"
                                        : "cursor-pointer border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={isSuperAdminRole}
                                      onChange={() => togglePermission(perm.id)}
                                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[var(--color-primary)] focus:ring-[var(--color-primary)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                          {perm.label}
                                        </span>
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                          {perm.key}
                                        </span>
                                      </div>
                                      {perm.description && (
                                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                          {perm.description}
                                        </p>
                                      )}
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <CreateRoleModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={async (createdRole) => {
          await reloadRoles(createdRole.id);
          setFeedback({
            type: "success",
            text: `Role "${createdRole.name}" created.`,
          });
        }}
      />

      <ConfirmModal
        isOpen={Boolean(roleToDelete)}
        isLoading={isDeleting}
        variant="danger"
        title="Delete Custom Role"
        description={`Are you sure you want to delete "${roleToDelete?.name}"? Users assigned to this role will lose its permissions.`}
        confirmLabel="Delete Role"
        onConfirm={handleDeleteRole}
        onClose={() => setRoleToDelete(null)}
      />
    </div>
  );
}

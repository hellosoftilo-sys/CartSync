"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Search, ShieldCheck, X } from "lucide-react";
import {
  assignUserCustomRole,
  getAllPermissions,
  getRoles,
  getUserPermissions,
  setUserOverrides,
} from "../../../../services/core/rbac.service";
import type {
  ICustomRole,
  IPermission,
  IPermissionOverrideInput,
  PermissionOverrideEffect,
} from "../../../../types/rbac.types";
import { extractRolePermissionIds } from "../../../../lib/rbac-utils";
import type { IUser } from "../../../../types/user";
import { SubmitButton } from "../../../common/form/SubmitButton";
import { usePermission } from "../../../shared/PermissionProvider";

export interface UserAccessModalProps {
  isOpen: boolean;
  user: IUser | null;
  currentUserId: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

type OverrideChoice = "INHERIT" | PermissionOverrideEffect;

export function UserAccessModal({
  isOpen,
  user,
  currentUserId,
  onClose,
  onSuccess,
}: UserAccessModalProps) {
  const { refreshPermissions } = usePermission();

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [roles, setRoles] = useState<ICustomRole[]>([]);
  const [permissions, setPermissions] = useState<IPermission[]>([]);
  const [initialRoleId, setInitialRoleId] = useState<string>("");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [initialOverrides, setInitialOverrides] = useState<
    Record<string, PermissionOverrideEffect>
  >({});
  const [overridesMap, setOverridesMap] = useState<
    Record<string, PermissionOverrideEffect>
  >({});
  const [searchTerm, setSearchTerm] = useState("");

  const handleClose = useCallback(() => {
    if (isSaving) return;
    setError(null);
    setSearchTerm("");
    onClose();
  }, [isSaving, onClose]);

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;

    const loadData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [userPermsRes, rolesRes, allPermsRes] = await Promise.all([
          getUserPermissions(user.id),
          getRoles(),
          getAllPermissions(),
        ]);

        if (cancelled) return;

        if (!userPermsRes.success || !userPermsRes.data) {
          setError(
            userPermsRes.message || "Failed to load user access details."
          );
        } else {
          const roleId = userPermsRes.data.customRole?.id ?? "";
          setInitialRoleId(roleId);
          setSelectedRoleId(roleId);

          const map: Record<string, PermissionOverrideEffect> = {};
          for (const item of userPermsRes.data.overrides ?? []) {
            map[item.permissionId] = item.effect;
          }
          setInitialOverrides(map);
          setOverridesMap(map);
        }

        if (rolesRes.success && Array.isArray(rolesRes.data)) {
          setRoles(rolesRes.data);
        }
        if (allPermsRes.success && Array.isArray(allPermsRes.data)) {
          setPermissions(allPermsRes.data);
        }
      } catch {
        if (!cancelled) {
          setError("An unexpected error occurred while loading access data.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSaving, handleClose]);

  const selectedRolePermissionIds = useMemo(() => {
    const role = roles.find((r) => r.id === selectedRoleId);
    return extractRolePermissionIds(role, permissions);
  }, [roles, selectedRoleId, permissions]);

  const groupedPermissions = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const filtered = query
      ? permissions.filter(
          (p) =>
            p.label.toLowerCase().includes(query) ||
            p.key.toLowerCase().includes(query) ||
            p.module.toLowerCase().includes(query)
        )
      : permissions;

    const groups = new Map<string, IPermission[]>();
    for (const perm of filtered) {
      const moduleName = perm.module || "General";
      const existing = groups.get(moduleName);
      if (existing) {
        existing.push(perm);
      } else {
        groups.set(moduleName, [perm]);
      }
    }
    return Array.from(groups.entries());
  }, [permissions, searchTerm]);

  const overrideCounts = useMemo(() => {
    let allow = 0;
    let deny = 0;
    for (const effect of Object.values(overridesMap)) {
      if (effect === "ALLOW") allow += 1;
      if (effect === "DENY") deny += 1;
    }
    return { allow, deny };
  }, [overridesMap]);

  const roleChanged = selectedRoleId !== initialRoleId;

  const overridesChanged = useMemo(() => {
    const initialKeys = Object.keys(initialOverrides);
    const currentKeys = Object.keys(overridesMap);
    if (initialKeys.length !== currentKeys.length) return true;
    for (const key of currentKeys) {
      if (initialOverrides[key] !== overridesMap[key]) return true;
    }
    return false;
  }, [initialOverrides, overridesMap]);

  if (!isOpen || !user) return null;

  const setOverrideChoice = (permissionId: string, choice: OverrideChoice) => {
    setOverridesMap((prev) => {
      const next = { ...prev };
      if (choice === "INHERIT") {
        delete next[permissionId];
      } else {
        next[permissionId] = choice;
      }
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleChanged && !overridesChanged) return;

    setIsSaving(true);
    setError(null);

    try {
      if (roleChanged) {
        const roleRes = await assignUserCustomRole(
          user.id,
          selectedRoleId || null
        );
        if (!roleRes.success) {
          setError(roleRes.message || "Failed to update user custom role.");
          return;
        }
      }

      if (overridesChanged) {
        const payload: IPermissionOverrideInput[] = Object.entries(
          overridesMap
        ).map(([permissionId, effect]) => ({
          permissionId,
          effect,
        }));

        const overridesRes = await setUserOverrides(user.id, payload);
        if (!overridesRes.success) {
          setError(
            overridesRes.message || "Failed to save permission overrides."
          );
          return;
        }
      }

      if (user.id === currentUserId) {
        await refreshPermissions();
      }

      onSuccess(`Updated access settings for ${user.name || user.email}.`);
      setSearchTerm("");
      onClose();
    } catch {
      setError("An unexpected error occurred while saving user access.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-access-title"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="user-access-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Manage Access — {user.name || user.email}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assign a custom role and configure per-user ALLOW / DENY
                permission overrides.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSave}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="mb-2 h-6 w-6 animate-spin text-[var(--color-primary)]" />
                Loading user permissions...
              </div>
            ) : (
              <>
                {/* 1. Custom Role Selector */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="user-custom-role-select"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Custom Role
                  </label>
                  <select
                    id="user-custom-role-select"
                    value={selectedRoleId}
                    onChange={(e) => setSelectedRoleId(e.target.value)}
                    disabled={isSaving}
                    className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition-colors focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">No Custom Role (Unassigned)</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                        {role.isSystem ? " (System)" : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Permissions from the selected custom role act as the
                    baseline when an override is set to Inherit.
                  </p>
                </div>

                {/* 2. Per-User Permission Overrides */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Per-User Permission Overrides
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {overrideCounts.allow} forced allow ·{" "}
                        {overrideCounts.deny} forced deny
                      </p>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search permissions..."
                        className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  {groupedPermissions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      No matching permissions found.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {groupedPermissions.map(([moduleName, modulePerms]) => (
                        <div
                          key={moduleName}
                          className="rounded-lg border border-slate-200 dark:border-slate-800"
                        >
                          <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                            {moduleName}
                          </div>

                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {modulePerms.map((perm) => {
                              const currentChoice: OverrideChoice =
                                (overridesMap[perm.id] as
                                  | OverrideChoice
                                  | undefined) ?? "INHERIT";
                              const inheritedFromRole =
                                selectedRolePermissionIds.has(perm.id);

                              return (
                                <div
                                  key={perm.id}
                                  className="flex flex-col justify-between gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                        {perm.label}
                                      </span>
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                        {perm.key}
                                      </span>
                                      {inheritedFromRole && (
                                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                                          In Role
                                        </span>
                                      )}
                                    </div>
                                    {perm.description && (
                                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                        {perm.description}
                                      </p>
                                    )}
                                  </div>

                                  <div
                                    role="group"
                                    aria-label={`Override for ${perm.label}`}
                                    className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950"
                                  >
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() =>
                                        setOverrideChoice(perm.id, "INHERIT")
                                      }
                                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                        currentChoice === "INHERIT"
                                          ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100"
                                          : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                                      }`}
                                    >
                                      Inherit
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() =>
                                        setOverrideChoice(perm.id, "ALLOW")
                                      }
                                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                        currentChoice === "ALLOW"
                                          ? "bg-emerald-600 text-white shadow-2xs"
                                          : "text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400"
                                      }`}
                                    >
                                      Allow
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() =>
                                        setOverrideChoice(perm.id, "DENY")
                                      }
                                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                        currentChoice === "DENY"
                                          ? "bg-red-600 text-white shadow-2xs"
                                          : "text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                                      }`}
                                    >
                                      Deny
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>

            <SubmitButton
              isLoading={isSaving}
              loadingText="Saving..."
              disabled={isLoading || (!roleChanged && !overridesChanged)}
            >
              Save Access
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}

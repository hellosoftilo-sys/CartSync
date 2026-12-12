"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldPlus, X } from "lucide-react";
import { createRole } from "../../../../services/core/rbac.service";
import type { ICustomRole } from "../../../../types/rbac.types";
import { FormInput } from "../../../common/form/FormInput";
import { SubmitButton } from "../../../common/form/SubmitButton";

export interface CreateRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (createdRole: ICustomRole) => void;
}

export function CreateRoleModal({
  isOpen,
  onClose,
  onSuccess,
}: CreateRoleModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setName("");
    setDescription("");
    setError(null);
  }, []);

  const handleClose = useCallback(() => {
    if (isSubmitting) return;
    resetForm();
    onClose();
  }, [isSubmitting, onClose, resetForm]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, handleClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Role name is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createRole({
        name: name.trim(),
        description: description.trim() || undefined,
      });

      if (!res.success || !res.data) {
        setError(res.message || "Failed to create role.");
        return;
      }

      onSuccess(res.data);
      resetForm();
      onClose();
    } catch {
      setError("An unexpected error occurred while creating the role.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-role-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <ShieldPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="create-role-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Create Custom Role
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Define a new role and configure its module permissions.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <FormInput
            label="Role Name"
            placeholder="e.g. Sales Manager"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            disabled={isSubmitting}
          />

          <div className="w-full space-y-1.5">
            <label
              htmlFor="role-description"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Description{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="role-description"
              rows={3}
              placeholder="Briefly describe what this role can access..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSubmitting}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-xs transition-colors focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>

            <SubmitButton isLoading={isSubmitting} loadingText="Creating...">
              Create Role
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}

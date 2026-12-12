"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { inviteUserAction } from "../../../../services/core/user.service";
import { IUserRole } from "../../../../types/user";
import { FormInput } from "../../../common/form/FormInput";
import { FormSelect, type ISelectOption } from "../../../common/form/FormSelect";
import { SubmitButton } from "../../../common/form/SubmitButton";

export interface InviteUserModalProps {
  isOpen: boolean;
  currentUserRole: IUserRole;
  onClose: () => void;
  onSuccess: () => void;
}

export function InviteUserModal({
  isOpen,
  currentUserRole,
  onClose,
  onSuccess,
}: InviteUserModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<IUserRole>(IUserRole.USER);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roleOptions: ISelectOption[] = [
    { label: "Standard User", value: IUserRole.USER },
    { label: "Admin", value: IUserRole.ADMIN },
    ...(currentUserRole === IUserRole.SUPER_ADMIN
      ? [{ label: "Super Admin", value: IUserRole.SUPER_ADMIN }]
      : []),
  ];

  const resetForm = () => {
    setName("");
    setEmail("");
    setRole(IUserRole.USER);
    setError(null);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        resetForm();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim()) {
      setError("Name and email address are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await inviteUserAction({
        name: name.trim(),
        email: email.trim(),
        role,
      });

      if (!res.success) {
        setError(res.message || "Failed to invite user.");
        return;
      }

      onSuccess();
      resetForm();
      onClose();
    } catch {
      setError("An unexpected error occurred while inviting the user.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-user-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="invite-user-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Invite / Create User
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Onboard a team member or portal user directly.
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
            label="Full Name"
            placeholder="e.g. Sarah Jenkins"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            disabled={isSubmitting}
          />

          <FormInput
            label="Email Address"
            type="email"
            placeholder="sarah@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={isSubmitting}
          />

          <FormSelect
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as IUserRole)}
            options={roleOptions}
            helperText="Invited users can be required to change their password on first login."
            disabled={isSubmitting}
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>

            <SubmitButton isLoading={isSubmitting} loadingText="Sending invite...">
              Create & Invite
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}

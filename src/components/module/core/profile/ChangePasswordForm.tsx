"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { getDefaultDashboard } from "../../../../lib/auth-utils";
import { changePasswordAction } from "../../../../services/core/auth.service";
import type { IUserRole } from "../../../../types/user";
import { FormPasswordInput } from "../../../common/form/FormPasswordInput";
import { SubmitButton } from "../../../common/form/SubmitButton";

export interface ChangePasswordFormProps {
  userRole: IUserRole;
  isForcedChange?: boolean;
}

export function ChangePasswordForm({
  userRole,
  isForcedChange = false,
}: ChangePasswordFormProps) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 8) {
      setFeedback({
        type: "error",
        text: "New password must be at least 8 characters long.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFeedback({
        type: "error",
        text: "New password and confirmation do not match.",
      });
      return;
    }

    if (currentPassword === newPassword) {
      setFeedback({
        type: "error",
        text: "New password must be different from your current password.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "success",
        text: res.message || "Password updated successfully.",
      });

      if (isForcedChange) {
        router.replace(getDefaultDashboard(userRole));
        router.refresh();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-lg space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Change Password
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Choose a strong password of at least 8 characters.
        </p>
      </div>

      {isForcedChange && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            You must set a new password before accessing the rest of your
            workspace.
          </span>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <FormPasswordInput
        label="Current Password"
        value={currentPassword}
        onChange={(e) => setCurrentPassword(e.target.value)}
        autoComplete="current-password"
        required
        disabled={isSubmitting}
      />

      <FormPasswordInput
        label="New Password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        autoComplete="new-password"
        helperText="Minimum 8 characters."
        required
        disabled={isSubmitting}
      />

      <FormPasswordInput
        label="Confirm New Password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        autoComplete="new-password"
        required
        disabled={isSubmitting}
      />

      <div className="flex justify-end pt-2">
        <SubmitButton isLoading={isSubmitting} loadingText="Updating...">
          Update Password
        </SubmitButton>
      </div>
    </form>
  );
}

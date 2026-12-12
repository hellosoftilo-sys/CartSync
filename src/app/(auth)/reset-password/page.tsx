"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { FormPasswordInput } from "../../../components/common/form/FormPasswordInput";
import { SubmitButton } from "../../../components/common/form/SubmitButton";
import { SIGNIN_ROUTE } from "../../../lib/auth-utils";
import { resetPasswordAction } from "../../../services/core/auth.service";

const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters long."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setFieldErrors({});

    if (!token) {
      setFeedback({
        type: "error",
        text: "Reset token is missing or invalid. Request a new reset link.",
      });
      return;
    }

    const parsed = resetPasswordSchema.safeParse({
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        newPassword: flat.newPassword?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await resetPasswordAction({
        token,
        newPassword: parsed.data.newPassword,
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      setFeedback({
        type: "success",
        text: res.message || "Password reset successfully. Redirecting...",
      });

      setTimeout(() => {
        router.replace(SIGNIN_ROUTE);
      }, 1200);
    } catch {
      setFeedback({
        type: "error",
        text: "Unable to reset password right now.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Set a new password
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Enter your new password below.
        </p>
      </div>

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

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormPasswordInput
          label="New Password"
          placeholder="••••••••"
          autoComplete="new-password"
          helperText="Minimum 8 characters."
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          error={fieldErrors.newPassword}
          required
          disabled={isSubmitting}
        />

        <FormPasswordInput
          label="Confirm New Password"
          placeholder="••••••••"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={fieldErrors.confirmPassword}
          required
          disabled={isSubmitting}
        />

        <SubmitButton
          isLoading={isSubmitting}
          loadingText="Resetting password..."
          className="w-full"
        >
          Reset Password
        </SubmitButton>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        <Link
          href="/signin"
          className="font-semibold text-[var(--color-primary)] hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="py-8 text-center text-sm text-slate-500">
          Loading reset form...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}

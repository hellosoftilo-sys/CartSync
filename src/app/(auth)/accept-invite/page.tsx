"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { FormInput } from "../../../components/common/form/FormInput";
import { FormPasswordInput } from "../../../components/common/form/FormPasswordInput";
import { SubmitButton } from "../../../components/common/form/SubmitButton";
import { acceptInviteAction } from "../../../services/core/auth.service";

const acceptInviteSchema = z
  .object({
    name: z.string().trim().min(2, "Full name must be at least 2 characters."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

function AcceptInviteForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    password?: string;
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
        text: "Invitation token is missing or invalid. Ask your administrator to resend the invite.",
      });
      return;
    }

    const parsed = acceptInviteSchema.safeParse({
      name,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flat.name?.[0],
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await acceptInviteAction({
        token,
        name: parsed.data.name,
        password: parsed.data.password,
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      const destination = res.data?.redirectTo || "/login";
      setFeedback({
        type: "success",
        text:
          res.message ||
          "Invitation accepted! Your account is active. Redirecting...",
      });

      setTimeout(() => {
        router.replace(destination);
      }, 1200);
    } catch {
      setFeedback({
        type: "error",
        text: "Unable to accept invitation right now. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Accept Invitation &amp; Set Password
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Complete your profile and choose a password to activate your account.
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

      {!token && !feedback && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
        >
          No invitation token found in the URL. Please use the link from your
          invitation email.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormInput
          label="Full Name"
          type="text"
          placeholder="Jane Doe"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          required
          disabled={isSubmitting}
        />

        <FormPasswordInput
          label="New Password"
          placeholder="••••••••"
          autoComplete="new-password"
          helperText="Minimum 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          required
          disabled={isSubmitting}
        />

        <FormPasswordInput
          label="Confirm Password"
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
          loadingText="Activating account..."
          className="w-full"
        >
          Activate Account
        </SubmitButton>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-[var(--color-primary)] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="py-8 text-center text-sm text-slate-500">
          Loading invitation form...
        </div>
      }
    >
      <AcceptInviteForm />
    </Suspense>
  );
}

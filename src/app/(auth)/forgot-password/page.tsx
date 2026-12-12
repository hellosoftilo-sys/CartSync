"use client";

import React, { useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { FormInput } from "../../../components/common/form/FormInput";
import { SubmitButton } from "../../../components/common/form/SubmitButton";
import { forgotPasswordAction } from "../../../services/core/auth.service";

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setEmailError(undefined);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailError(parsed.error.flatten().fieldErrors.email?.[0]);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await forgotPasswordAction(parsed.data.email);
      if (!res.success) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      setFeedback({
        type: "success",
        text:
          res.message ||
          "If an account exists for that email, a reset link has been sent.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Unable to process your request right now.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Forgot your password?
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Enter your email and we&apos;ll send you a reset link.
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
        <FormInput
          label="Email Address"
          type="email"
          placeholder="you@company.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={emailError}
          required
          disabled={isSubmitting}
        />

        <SubmitButton
          isLoading={isSubmitting}
          loadingText="Sending reset link..."
          className="w-full"
        >
          Send Reset Link
        </SubmitButton>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Remembered your password?{" "}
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

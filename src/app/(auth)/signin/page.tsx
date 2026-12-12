"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { FormInput } from "../../../components/common/form/FormInput";
import { FormPasswordInput } from "../../../components/common/form/FormPasswordInput";
import { SubmitButton } from "../../../components/common/form/SubmitButton";
import { siteConfig } from "../../../config/site.config";
import {
  CHANGE_PASSWORD_ROUTE,
  getSafeRedirectPath,
  mustForcePasswordChange,
} from "../../../lib/auth-utils";
import { signInAction } from "../../../services/core/auth.service";

const signInSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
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

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await signInAction(parsed.data);
      if (!res.success || !res.data?.user) {
        setFeedback({
          type: "error",
          text: res.message || "Invalid email or password.",
        });
        return;
      }

      const { user } = res.data;
      setFeedback({
        type: "success",
        text: "Signed in successfully. Redirecting...",
      });

      const destination = mustForcePasswordChange(user)
        ? CHANGE_PASSWORD_ROUTE
        : getSafeRedirectPath(callbackUrl, user.role, user);

      router.replace(destination);
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Unable to sign in right now. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Sign in to your account
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Enter your credentials to access {siteConfig.appName}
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
          error={fieldErrors.email}
          required
          disabled={isSubmitting}
        />

        <div className="space-y-1.5">
          <FormPasswordInput
            label="Password"
            placeholder="••••••••"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
            disabled={isSubmitting}
          />
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <SubmitButton
          isLoading={isSubmitting}
          loadingText="Signing in..."
          className="w-full"
        >
          Sign In
        </SubmitButton>
      </form>

      {siteConfig.features.allowPublicSignup && (
        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-semibold text-[var(--color-primary)] hover:underline"
          >
            Sign up
          </Link>
        </p>
      )}
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="py-8 text-center text-sm text-slate-500">
          Loading sign-in form...
        </div>
      }
    >
      <SignInForm />
    </Suspense>
  );
}

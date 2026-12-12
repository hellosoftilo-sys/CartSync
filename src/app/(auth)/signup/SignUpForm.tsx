"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { FormInput } from "../../../components/common/form/FormInput";
import { FormPasswordInput } from "../../../components/common/form/FormPasswordInput";
import { SubmitButton } from "../../../components/common/form/SubmitButton";
import { siteConfig } from "../../../config/site.config";
import { SIGNIN_ROUTE, getDefaultDashboard } from "../../../lib/auth-utils";
import { signUpAction } from "../../../services/core/auth.service";

const signUpSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters."),
    email: z.string().trim().email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export function SignUpForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"name" | "email" | "password" | "confirmPassword", string>>
  >({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setFieldErrors({});

    const parsed = signUpSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flat.name?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await signUpAction({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.message || "Unable to create account.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: "Account created successfully. Redirecting...",
      });

      if (res.data?.user) {
        router.replace(getDefaultDashboard(res.data.user.role));
      } else {
        router.replace(SIGNIN_ROUTE);
      }
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "An unexpected error occurred during registration.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Create your account
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Get started with {siteConfig.appName}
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
          label="Full Name"
          placeholder="Alex Morgan"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          required
          disabled={isSubmitting}
        />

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

        <FormPasswordInput
          label="Password"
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
          loadingText="Creating account..."
          className="w-full"
        >
          Create Account
        </SubmitButton>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Already have an account?{" "}
        <Link
          href="/signin"
          className="font-semibold text-[var(--color-primary)] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

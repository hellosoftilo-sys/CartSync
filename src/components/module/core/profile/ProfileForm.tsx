"use client";

import React, { useState } from "react";
import { updateMyProfile } from "../../../../services/core/user.service";
import type { IAuthUser, IUser } from "../../../../types/user";
import { FormInput } from "../../../common/form/FormInput";
import { SubmitButton } from "../../../common/form/SubmitButton";

export interface ProfileFormProps {
  initialUser: Partial<IUser> & Pick<IAuthUser, "name" | "email" | "role">;
}

export function ProfileForm({ initialUser }: ProfileFormProps) {
  const [name, setName] = useState(initialUser.name ?? "");
  const [phone, setPhone] = useState(initialUser.phone ?? "");
  const [avatar, setAvatar] = useState(initialUser.avatar ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!name.trim()) {
      setFeedback({ type: "error", text: "Name cannot be empty." });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updateMyProfile({
        name: name.trim(),
        phone: phone.trim() || undefined,
        avatar: avatar.trim() || undefined,
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      setFeedback({
        type: "success",
        text: res.message || "Profile updated successfully.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Profile Information
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Update your personal details and contact information.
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

      <div className="grid gap-4 sm:grid-cols-2">
        <FormInput
          label="Full Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          disabled={isSubmitting}
        />

        <FormInput
          label="Email Address"
          value={initialUser.email}
          disabled
          helperText="Email cannot be changed directly."
        />

        <FormInput
          label="Phone Number"
          type="tel"
          placeholder="+1 (555) 000-0000"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={isSubmitting}
        />

        <FormInput
          label="Assigned Role"
          value={initialUser.role.replace("_", " ")}
          disabled
        />
      </div>

      <FormInput
        label="Avatar URL"
        type="url"
        placeholder="https://example.com/avatar.png"
        value={avatar}
        onChange={(e) => setAvatar(e.target.value)}
        disabled={isSubmitting}
      />

      <div className="flex justify-end pt-2">
        <SubmitButton isLoading={isSubmitting} loadingText="Saving changes...">
          Save Changes
        </SubmitButton>
      </div>
    </form>
  );
}

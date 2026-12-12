"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Info,
  Mail,
  Save,
  Send,
  ShieldCheck,
} from "lucide-react";
import {
  sendTestEmail,
  updateMailConfig,
} from "../../../../services/core/notification.service";
import type { IMailConfig } from "../../../../types/notification.types";
import { FormInput } from "../../../common/form/FormInput";
import { SubmitButton } from "../../../common/form/SubmitButton";

export interface MailConfigFormProps {
  initialConfig: IMailConfig | null;
}

const DEFAULT_CONFIG: IMailConfig = {
  host: "",
  port: 587,
  secure: false,
  username: "",
  password: "",
  fromName: "",
  fromEmail: "",
  isEnabled: false,
};

export function MailConfigForm({ initialConfig }: MailConfigFormProps) {
  const [form, setForm] = useState<IMailConfig>({
    ...DEFAULT_CONFIG,
    ...initialConfig,
    password: "",
  });
  const [testEmail, setTestEmail] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [testFeedback, setTestFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);

    try {
      const payload = {
        host: form.host.trim(),
        port: Number(form.port) || 587,
        secure: form.secure,
        username: form.username.trim(),
        ...(form.password?.trim() ? { password: form.password } : {}),
        fromName: form.fromName.trim(),
        fromEmail: form.fromEmail.trim(),
        isEnabled: form.isEnabled,
      };

      const res = await updateMailConfig(payload);
      if (res.success) {
        if (res.data) {
          setForm({
            ...DEFAULT_CONFIG,
            ...res.data,
            password: "",
          });
        } else {
          setForm((prev) => ({ ...prev, password: "" }));
        }
        setFeedback({
          type: "success",
          text: res.message || "SMTP configuration saved successfully.",
        });
      } else {
        setFeedback({
          type: "error",
          text: res.message || "Failed to save SMTP configuration.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "An unexpected error occurred while saving SMTP settings.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = testEmail.trim();
    if (!target) return;

    setIsSendingTest(true);
    setTestFeedback(null);

    try {
      const res = await sendTestEmail(target);
      if (res.success) {
        setTestFeedback({
          type: "success",
          text: res.message || `Test email sent to ${target}.`,
        });
      } else {
        setTestFeedback({
          type: "error",
          text: res.message || "Failed to send test email.",
        });
      }
    } catch {
      setTestFeedback({
        type: "error",
        text: "Failed to connect while sending test email.",
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-border bg-surface p-6 shadow-xs"
      >
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-start gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: "var(--color-primary)" }}
            >
              <Mail className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-foreground">
                SMTP Server &amp; Sender Identity
              </h3>
              <p className="text-xs text-muted-foreground">
                Configure outbound mail delivery for transactional alerts and
                system notifications.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-elevated px-3 py-2">
            <span className="text-xs font-semibold text-foreground">
              {form.isEnabled ? "Email Delivery Enabled" : "Email Delivery Disabled"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={form.isEnabled}
              onClick={() =>
                setForm((prev) => ({ ...prev, isEnabled: !prev.isEnabled }))
              }
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                form.isEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  form.isEnabled ? "translate-x-5" : "translate-x-1"
                }`}
              />
            </button>
          </label>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mb-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <Info className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            label="SMTP Host"
            placeholder="smtp.gmail.com"
            required
            value={form.host}
            onChange={(e) => setForm({ ...form, host: e.target.value })}
          />

          <FormInput
            label="SMTP Port"
            type="number"
            placeholder="587"
            required
            value={String(form.port)}
            onChange={(e) =>
              setForm({ ...form, port: Number(e.target.value) || 587 })
            }
          />

          <FormInput
            label="SMTP Username"
            placeholder="notifications@company.com"
            required
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />

          <FormInput
            label="SMTP Password"
            type="password"
            placeholder="Leave blank to keep existing password"
            autoComplete="new-password"
            value={form.password ?? ""}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />

          <FormInput
            label="From Name"
            placeholder="Softilo Core Engine"
            required
            value={form.fromName}
            onChange={(e) => setForm({ ...form, fromName: e.target.value })}
          />

          <FormInput
            label="From Email"
            type="email"
            placeholder="no-reply@company.com"
            required
            value={form.fromEmail}
            onChange={(e) => setForm({ ...form, fromEmail: e.target.value })}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              checked={form.secure}
              onChange={(e) => setForm({ ...form, secure: e.target.checked })}
              className="h-4 w-4 rounded border-border accent-[var(--color-primary)]"
            />
            <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            <span>Use SSL/TLS (typically port 465)</span>
          </label>

          <SubmitButton isLoading={isSaving} loadingText="Saving...">
            <Save className="h-4 w-4" />
            Save SMTP Settings
          </SubmitButton>
        </div>
      </form>

      {/* Send Test Email Card */}
      <form
        onSubmit={handleSendTest}
        className="rounded-xl border border-border bg-surface p-6 shadow-xs"
      >
        <div className="mb-4">
          <h3 className="text-base font-semibold text-foreground">
            Send Test Email
          </h3>
          <p className="text-xs text-muted-foreground">
            Verify your SMTP credentials and sender identity by sending a live
            test message.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <FormInput
            label="Recipient Email Address"
            type="email"
            required
            placeholder="admin@company.com"
            containerClassName="flex-1"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
          />
          <SubmitButton
            type="submit"
            variant="secondary"
            isLoading={isSendingTest}
            loadingText="Sending..."
            className="sm:mb-0.5"
          >
            <Send className="h-4 w-4" />
            Send Test Email
          </SubmitButton>
        </div>

        {testFeedback && (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${
              testFeedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            }`}
          >
            {testFeedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <Info className="h-4 w-4 shrink-0" />
            )}
            <span>{testFeedback.text}</span>
          </div>
        )}
      </form>
    </div>
  );
}

"use client";

import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Info,
  Mail,
  Plus,
  Save,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { updateEmailTemplate } from "../../../../services/core/notification.service";
import type { IEmailTemplate } from "../../../../types/notification.types";
import { FormInput } from "../../../common/form/FormInput";
import { SubmitButton } from "../../../common/form/SubmitButton";

export interface EmailTemplatesManagerProps {
  initialTemplates: IEmailTemplate[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface EmailTagInputProps {
  label: string;
  helperText?: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}

function EmailTagInput({
  label,
  helperText,
  values,
  onChange,
  placeholder = "Type email and press Enter or comma",
}: EmailTagInputProps) {
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const commitEmails = (raw: string) => {
    const candidates = raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (candidates.length === 0) return;

    const invalid = candidates.filter((email) => !EMAIL_REGEX.test(email));
    if (invalid.length > 0) {
      setError(`Invalid email: ${invalid[0]}`);
      return;
    }

    const merged = Array.from(new Set([...values, ...candidates]));
    onChange(merged);
    setInputValue("");
    setError(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitEmails(inputValue);
    } else if (e.key === "Backspace" && !inputValue && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  const removeTag = (emailToRemove: string) => {
    onChange(values.filter((email) => email !== emailToRemove));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium text-foreground">{label}</label>
      <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-[var(--color-primary)]/30">
        {values.map((email) => (
          <span
            key={email}
            className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
          >
            <span>{email}</span>
            <button
              type="button"
              onClick={() => removeTag(email)}
              aria-label={`Remove ${email}`}
              className="rounded-xs text-muted-foreground hover:text-red-500"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => commitEmails(inputValue)}
          placeholder={values.length === 0 ? placeholder : "Add another..."}
          className="min-w-[160px] flex-1 bg-transparent py-1 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>
      {error ? (
        <p className="text-xs text-red-500">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      ) : null}
    </div>
  );
}

export function EmailTemplatesManager({
  initialTemplates,
}: EmailTemplatesManagerProps) {
  const [templates, setTemplates] =
    useState<IEmailTemplate[]>(initialTemplates);
  const [editingTemplate, setEditingTemplate] =
    useState<IEmailTemplate | null>(null);
  const [subject, setSubject] = useState("");
  const [htmlBody, setHtmlBody] = useState("");
  const [toRecipients, setToRecipients] = useState<string[]>([]);
  const [ccRecipients, setCcRecipients] = useState<string[]>([]);
  const [bccRecipients, setBccRecipients] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const openEditor = (tpl: IEmailTemplate) => {
    setEditingTemplate(tpl);
    setSubject(tpl.subject);
    setHtmlBody(tpl.htmlBody);
    setToRecipients(tpl.toRecipients ?? []);
    setCcRecipients(tpl.ccRecipients ?? []);
    setBccRecipients(tpl.bccRecipients ?? []);
    setIsActive(tpl.isActive);
    setFeedback(null);
  };

  const handleToggleActive = async (
    e: React.MouseEvent,
    tpl: IEmailTemplate
  ) => {
    e.stopPropagation();
    setTogglingId(tpl.id);
    setFeedback(null);
    try {
      const res = await updateEmailTemplate(tpl.id, {
        isActive: !tpl.isActive,
      });
      if (res.success) {
        setTemplates((prev) =>
          prev.map((item) =>
            item.id === tpl.id
              ? res.data ?? { ...item, isActive: !tpl.isActive }
              : item
          )
        );
      } else {
        setFeedback({
          type: "error",
          text: res.message || "Failed to update template status.",
        });
      }
    } finally {
      setTogglingId(null);
    }
  };

  const insertVariable = (variable: string) => {
    const token = `{{${variable}}}`;
    const textarea = bodyTextareaRef.current;
    if (!textarea) {
      setHtmlBody((prev) => `${prev}${token}`);
      return;
    }

    const start = textarea.selectionStart ?? htmlBody.length;
    const end = textarea.selectionEnd ?? htmlBody.length;
    const updated =
      htmlBody.slice(0, start) + token + htmlBody.slice(end);
    setHtmlBody(updated);

    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + token.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;

    setIsSaving(true);
    setFeedback(null);

    try {
      const res = await updateEmailTemplate(editingTemplate.id, {
        subject: subject.trim(),
        htmlBody,
        toRecipients,
        ccRecipients,
        bccRecipients,
        isActive,
      });

      if (res.success) {
        setTemplates((prev) =>
          prev.map((item) =>
            item.id === editingTemplate.id
              ? res.data ?? {
                  ...item,
                  subject: subject.trim(),
                  htmlBody,
                  toRecipients,
                  ccRecipients,
                  bccRecipients,
                  isActive,
                }
              : item
          )
        );
        setEditingTemplate(null);
        setFeedback({
          type: "success",
          text: `Template "${editingTemplate.name || editingTemplate.eventKey}" updated.`,
        });
      } else {
        setFeedback({
          type: "error",
          text: res.message || "Failed to save email template.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "An unexpected error occurred while updating template.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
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

      {templates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface p-12 text-center">
          <Mail className="mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            No email templates found
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Event templates from your backend will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {templates.map((tpl) => {
            const extraCount =
              (tpl.toRecipients?.length ?? 0) +
              (tpl.ccRecipients?.length ?? 0) +
              (tpl.bccRecipients?.length ?? 0);

            return (
              <div
                key={tpl.id}
                onClick={() => openEditor(tpl)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openEditor(tpl);
                  }
                }}
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-border bg-surface p-5 shadow-xs transition-all hover:border-[var(--color-primary)]/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                        {tpl.eventKey}
                      </span>
                      <h4 className="mt-2 truncate text-sm font-semibold text-foreground">
                        {tpl.name || tpl.eventKey}
                      </h4>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={tpl.isActive}
                      aria-label={`Toggle ${tpl.eventKey}`}
                      disabled={togglingId === tpl.id}
                      onClick={(e) => void handleToggleActive(e, tpl)}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                        tpl.isActive
                          ? "bg-emerald-500"
                          : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          tpl.isActive ? "translate-x-5" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <p className="mt-2 line-clamp-1 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Subject:</span>{" "}
                    {tpl.subject}
                  </p>
                  {tpl.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {tpl.description}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    {extraCount > 0
                      ? `${extraCount} extra route${extraCount === 1 ? "" : "s"}`
                      : "Primary recipient only"}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--color-primary)] opacity-80 group-hover:opacity-100">
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Template
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Template Editor Drawer */}
      {editingTemplate && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setEditingTemplate(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Edit ${editingTemplate.eventKey}`}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                  {editingTemplate.eventKey}
                </span>
                <h3 className="mt-1 text-base font-semibold text-foreground">
                  {editingTemplate.name || "Edit Email Template"}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                aria-label="Close template editor"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <form
              onSubmit={handleSaveTemplate}
              className="flex flex-1 flex-col overflow-y-auto p-6"
            >
              <div className="space-y-5">
                <FormInput
                  label="Email Subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Welcome to {{appName}}"
                />

                {/* Variables Chips */}
                {editingTemplate.variables &&
                  editingTemplate.variables.length > 0 && (
                    <div className="rounded-lg border border-border bg-surface-elevated p-3">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Sparkles className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                        <span>Click to insert template variables</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {editingTemplate.variables.map((variable) => (
                          <button
                            key={variable}
                            type="button"
                            onClick={() => insertVariable(variable)}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 font-mono text-xs text-foreground transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                          >
                            <Plus className="h-3 w-3" />
                            {`{{${variable}}}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {/* HTML Body */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="template-html-body"
                    className="text-sm font-medium text-foreground"
                  >
                    HTML Body
                  </label>
                  <textarea
                    id="template-html-body"
                    ref={bodyTextareaRef}
                    rows={8}
                    required
                    value={htmlBody}
                    onChange={(e) => setHtmlBody(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30"
                    placeholder="<p>Hello {{name}},</p>"
                  />
                </div>

                {/* Multi-Recipient Routing */}
                <div className="space-y-4 rounded-xl border border-border bg-surface-elevated p-4">
                  <div>
                    <h4 className="text-sm font-semibold text-foreground">
                      Multi-Recipient Routing
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      Add extra team members or distribution lists to receive
                      copies whenever this event fires.
                    </p>
                  </div>

                  <EmailTagInput
                    label="Extra Recipients (To)"
                    values={toRecipients}
                    onChange={setToRecipients}
                    helperText="Additional primary recipients alongside the event user."
                  />

                  <EmailTagInput
                    label="CC Recipients"
                    values={ccRecipients}
                  onChange={setCcRecipients}
                  />

                  <EmailTagInput
                    label="BCC Recipients"
                    values={bccRecipients}
                    onChange={setBccRecipients}
                  />
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-[var(--color-primary)]"
                  />
                  <span>Template active</span>
                </label>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingTemplate(null)}
                    className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <SubmitButton isLoading={isSaving} loadingText="Saving...">
                    <Save className="h-4 w-4" />
                    Save Template
                  </SubmitButton>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

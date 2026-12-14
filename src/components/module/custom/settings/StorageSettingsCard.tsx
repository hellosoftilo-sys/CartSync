"use client";

import React, { useEffect, useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  PlugZap,
  Save,
  ShieldAlert,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  testStorageSettingsAction,
  updateStorageSettingsAction,
  type IStorageCredentials,
  type IStorageSettings,
  type StorageProvider,
} from "../../../../services/custom/storage.service";
import { usePermission } from "../../../shared/PermissionProvider";

interface ProviderFieldConfig {
  key: keyof IStorageCredentials;
  label: string;
  placeholder: string;
  isSecret?: boolean;
  helperText?: string;
}

interface ProviderOptionConfig {
  id: StorageProvider;
  name: string;
  badge?: string;
  badgeTone?: "emerald" | "blue" | "violet" | "amber" | "slate";
  tagline: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  guideTitle?: string;
  guideUrl?: string;
  guideUrlLabel?: string;
  guideSteps?: string[];
  fields: ProviderFieldConfig[];
}

const PROVIDER_OPTIONS: ProviderOptionConfig[] = [
  {
    id: "SYSTEM_DEFAULT",
    name: "System Default",
    badge: "Built-in",
    badgeTone: "slate",
    tagline: "CartSync Managed Storage",
    description:
      "Ready out of the box with zero setup. Ideal for getting started immediately.",
    icon: HardDrive,
    fields: [],
  },
  {
    id: "CLOUDINARY",
    name: "Cloudinary",
    badge: "Recommended",
    badgeTone: "emerald",
    tagline: "25GB Free/mo + Auto Image Optimization",
    description:
      "Automatically compresses & converts product photos to WebP for faster storefront loading.",
    icon: Cloud,
    guideTitle: "3-Step Cloudinary Setup (under 2 mins)",
    guideUrl: "https://cloudinary.com/console",
    guideUrlLabel: "cloudinary.com/console",
    guideSteps: [
      "Sign in or create a free account at cloudinary.com/console.",
      "Copy your Cloud Name from the top of the Programmable Media Dashboard.",
      "Go to Settings -> API Keys (or click Go to API Keys) and copy your API Key & API Secret below.",
    ],
    fields: [
      {
        key: "cloudName",
        label: "Cloud Name",
        placeholder: "e.g. dxyz123abc",
      },
      {
        key: "apiKey",
        label: "API Key",
        placeholder: "e.g. 123456789012345",
        isSecret: true,
      },
      {
        key: "apiSecret",
        label: "API Secret",
        placeholder: "Enter your Cloudinary API Secret",
        isSecret: true,
      },
    ],
  },
  {
    id: "IMGBB",
    name: "ImgBB",
    badge: "Easiest",
    badgeTone: "blue",
    tagline: "Unlimited Free with just 1 API Key",
    description:
      "Fastest 30-second setup — paste a single API key and start uploading product photos.",
    icon: ImageIcon,
    guideTitle: "2-Step ImgBB Setup (30 seconds)",
    guideUrl: "https://api.imgbb.com",
    guideUrlLabel: "api.imgbb.com",
    guideSteps: [
      "Log in to ImgBB and visit api.imgbb.com.",
      "Click 'Add API Key' (or copy your existing key) and paste it below.",
    ],
    fields: [
      {
        key: "imgbbApiKey",
        label: "API Key",
        placeholder: "Enter your ImgBB API Key",
        isSecret: true,
      },
    ],
  },
  {
    id: "IMAGEKIT",
    name: "ImageKit.io",
    badge: "Fast Asia CDN",
    badgeTone: "violet",
    tagline: "20GB Free Storage & Bandwidth",
    description:
      "Low-latency image delivery across South Asia & global edge nodes with real-time resizing.",
    icon: Zap,
    guideTitle: "3-Step ImageKit Setup",
    guideUrl: "https://imagekit.io/dashboard",
    guideUrlLabel: "imagekit.io/dashboard",
    guideSteps: [
      "Sign up for free at imagekit.io/dashboard.",
      "Open Developer Options -> API Keys from the left sidebar.",
      "Copy your URL Endpoint, Public Key, and Private Key into the fields below.",
    ],
    fields: [
      {
        key: "urlEndpoint",
        label: "URL Endpoint",
        placeholder: "https://ik.imagekit.io/your_id",
      },
      {
        key: "publicKey",
        label: "Public Key",
        placeholder: "public_xxxxxxxxxxxxxxxxxxxx",
        isSecret: true,
      },
      {
        key: "privateKey",
        label: "Private Key",
        placeholder: "private_xxxxxxxxxxxxxxxxxxxx",
        isSecret: true,
      },
    ],
  },
  {
    id: "CLOUDFLARE_R2",
    name: "Cloudflare R2",
    badge: "Zero Bandwidth Fee",
    badgeTone: "amber",
    tagline: "10GB Free S3 Storage",
    description:
      "Zero egress fees on storefront traffic with S3-compatible object storage.",
    icon: Database,
    guideTitle: "Quick Cloudflare R2 Setup",
    guideUrl: "https://dash.cloudflare.com",
    guideUrlLabel: "dash.cloudflare.com",
    guideSteps: [
      "Open R2 Object Storage in dash.cloudflare.com and create a bucket (enable Public Development URL or attach a custom domain).",
      "In R2 Overview, click 'Manage R2 API Tokens' -> Create API Token (Object Read & Write).",
      "Paste your S3 Endpoint URL, Bucket Name, Access Key ID, Secret Access Key, and Public Domain below.",
    ],
    fields: [
      {
        key: "endpoint",
        label: "S3 Endpoint URL",
        placeholder: "https://<account_id>.r2.cloudflarestorage.com",
      },
      {
        key: "bucket",
        label: "Bucket Name",
        placeholder: "e.g. cartsync-media",
      },
      {
        key: "accessKeyId",
        label: "Access Key ID",
        placeholder: "Enter R2 Access Key ID",
        isSecret: true,
      },
      {
        key: "secretAccessKey",
        label: "Secret Access Key",
        placeholder: "Enter R2 Secret Access Key",
        isSecret: true,
      },
      {
        key: "publicBaseUrl",
        label: "Public Domain / R2.dev URL",
        placeholder: "https://pub-xxxx.r2.dev or https://cdn.yourstore.com",
        helperText: "Used to serve uploaded product images on your storefront.",
      },
    ],
  },
];

const BADGE_CLASSES: Record<
  NonNullable<ProviderOptionConfig["badgeTone"]>,
  string
> = {
  emerald:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  blue: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  violet:
    "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  amber:
    "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export interface StorageSettingsCardProps {
  initialSettings: IStorageSettings;
  loadError?: string | null;
}

export function StorageSettingsCard({
  initialSettings,
  loadError = null,
}: StorageSettingsCardProps) {
  const { hasPermission, isSuperAdmin } = usePermission();
  const canManageSettings = isSuperAdmin || hasPermission("settings.manage");

  const [provider, setProvider] = useState<StorageProvider>(
    initialSettings.provider
  );
  const [credentials, setCredentials] = useState<IStorageCredentials>(
    initialSettings.credentials ?? {}
  );
  const [maskedCredentials, setMaskedCredentials] = useState<
    Partial<Record<keyof IStorageCredentials, string>>
  >(initialSettings.maskedCredentials ?? {});
  const [savedFields, setSavedFields] = useState<Set<string>>(
    () => new Set(initialSettings.savedCredentialFields ?? [])
  );
  const [verifiedAt, setVerifiedAt] = useState<string | null>(
    initialSettings.verifiedAt ?? null
  );
  const [visibleSecrets, setVisibleSecrets] = useState<Record<string, boolean>>(
    {}
  );

  const [testResult, setTestResult] = useState<{
    type: "success" | "error";
    text: string;
    latencyMs?: number;
  } | null>(null);

  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [isTesting, startTesting] = useTransition();
  const [isSaving, startSaving] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeProvider =
    PROVIDER_OPTIONS.find((p) => p.id === provider) ?? PROVIDER_OPTIONS[0];

  const handleSelectProvider = (nextProvider: StorageProvider) => {
    if (!canManageSettings || isTesting || isSaving) return;
    setProvider(nextProvider);
    setTestResult(null);
  };

  const handleFieldChange = (
    key: keyof IStorageCredentials,
    value: string
  ) => {
    setCredentials((prev) => ({ ...prev, [key]: value }));
    setTestResult(null);
  };

  const toggleSecretVisibility = (key: string) => {
    setVisibleSecrets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const buildPayloadCredentials = (): IStorageCredentials => {
    const payload: IStorageCredentials = {};
    for (const field of activeProvider.fields) {
      const typed = credentials[field.key]?.trim();
      if (typed) {
        payload[field.key] = typed;
      } else if (maskedCredentials[field.key]) {
        payload[field.key] = maskedCredentials[field.key];
      }
    }
    return payload;
  };

  const validateRequiredInputs = (): string | null => {
    if (provider === "SYSTEM_DEFAULT") return null;
    const missing = activeProvider.fields.filter((field) => {
      const hasTyped = Boolean(credentials[field.key]?.trim());
      const hasSaved =
        savedFields.has(field.key) || Boolean(maskedCredentials[field.key]);
      return !hasTyped && !hasSaved;
    });
    if (missing.length > 0) {
      return `Please enter ${missing.map((f) => f.label).join(", ")} before continuing.`;
    }
    return null;
  };

  const handleTestConnection = () => {
    if (!canManageSettings || provider === "SYSTEM_DEFAULT") return;
    const validationError = validateRequiredInputs();
    if (validationError) {
      setTestResult({ type: "error", text: validationError });
      return;
    }

    setTestResult(null);
    startTesting(async () => {
      const res = await testStorageSettingsAction({
        provider,
        credentials: buildPayloadCredentials(),
      });

      if (res.success && res.data?.connected) {
        setVerifiedAt(new Date().toISOString());
        setTestResult({
          type: "success",
          text: `Connected in ${res.data.latencyMs ?? 0}ms`,
          latencyMs: res.data.latencyMs,
        });
      } else {
        setTestResult({
          type: "error",
          text:
            res.data?.message ||
            res.message ||
            "Connection failed. Please verify your credentials.",
        });
      }
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSettings) return;

    const validationError = validateRequiredInputs();
    if (validationError) {
      setTestResult({ type: "error", text: validationError });
      return;
    }

    setToast(null);
    startSaving(async () => {
      const payloadCreds =
        provider === "SYSTEM_DEFAULT" ? undefined : buildPayloadCredentials();

      const res = await updateStorageSettingsAction({
        provider,
        credentials: payloadCreds,
      });

      if (res.success) {
        const nextSaved = new Set<string>(
          res.data?.savedCredentialFields ?? []
        );
        for (const field of activeProvider.fields) {
          if (credentials[field.key]?.trim()) {
            nextSaved.add(field.key);
          }
        }
        setSavedFields(nextSaved);
        if (res.data?.maskedCredentials) {
          setMaskedCredentials(res.data.maskedCredentials);
        }
        if (res.data?.credentials) {
          setCredentials(res.data.credentials);
        }
        if (res.data?.verifiedAt !== undefined) {
          setVerifiedAt(res.data.verifiedAt ?? null);
        }
        setVisibleSecrets({});
        setToast({
          type: "success",
          text:
            provider === "SYSTEM_DEFAULT"
              ? "Image storage reset to System Default."
              : `${activeProvider.name} storage settings saved.`,
        });
      } else {
        setToast({
          type: "error",
          text: res.message || "Failed to save storage settings.",
        });
      }
    });
  };

  return (
    <section
      id="image-storage-settings"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      {toast && (
        <div
          role="status"
          className={`fixed top-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === "success"
              ? "border-emerald-200 bg-white text-emerald-800 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-emerald-300"
              : "border-rose-200 bg-white text-rose-800 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-300"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400">
            <Cloud className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Image Storage &amp; CDN Settings
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Active: {activeProvider.name}
              </span>
              {verifiedAt && provider !== "SYSTEM_DEFAULT" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Verified
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Connect your own free image CDN in under 2 minutes to store
              product photos with zero bandwidth bottlenecks.
            </p>
          </div>
        </div>

        {!canManageSettings && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Read-only (requires settings.manage)
          </span>
        )}
      </div>

      {loadError && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Could not reach storage settings API ({loadError}). Showing defaults.
        </div>
      )}

      <form onSubmit={handleSave} className="mt-5 space-y-5">
        {/* Provider Selector Cards */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Choose Storage Provider
          </label>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PROVIDER_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = provider === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={!canManageSettings || isTesting || isSaving}
                  onClick={() => handleSelectProvider(option.id)}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                    isSelected
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5 ring-1 ring-[var(--color-primary)]"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          isSelected
                            ? "bg-[var(--color-primary)] text-white"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {option.name}
                      </span>
                    </div>
                    {option.badge && (
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          BADGE_CLASSES[option.badgeTone ?? "slate"]
                        }`}
                      >
                        {option.badge}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {option.tagline}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {option.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Credential Form & Mini Guide */}
        {provider === "SYSTEM_DEFAULT" ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  System Default storage is active
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  No API keys required. When your catalog grows, select{" "}
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Cloudinary
                  </span>{" "}
                  or{" "}
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    ImgBB
                  </span>{" "}
                  above to connect your own free CDN account.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-5 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/40 lg:grid-cols-5">
            {/* Credential Inputs */}
            <div className="space-y-3.5 lg:col-span-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {activeProvider.name} Credentials
                </h4>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  AES-256-GCM encrypted at rest
                </span>
              </div>

              {activeProvider.fields.map((field) => {
                const value = credentials[field.key] ?? "";
                const maskedValue = maskedCredentials[field.key];
                const isAlreadySaved =
                  savedFields.has(field.key) || Boolean(maskedValue);
                const isVisible = Boolean(visibleSecrets[field.key]);
                const inputType =
                  field.isSecret && !isVisible ? "password" : "text";
                const placeholder = isAlreadySaved
                  ? maskedValue || "••••••••"
                  : field.placeholder;

                return (
                  <div key={field.key}>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`storage-${provider}-${field.key}`}
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        {field.label}
                      </label>
                      {isAlreadySaved && !value && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Saved
                        </span>
                      )}
                    </div>

                    <div className="relative mt-1">
                      <input
                        id={`storage-${provider}-${field.key}`}
                        type={inputType}
                        value={value}
                        onChange={(e) =>
                          handleFieldChange(field.key, e.target.value)
                        }
                        placeholder={placeholder}
                        disabled={!canManageSettings || isTesting || isSaving}
                        autoComplete="off"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                      {field.isSecret && (
                        <button
                          type="button"
                          onClick={() => toggleSecretVisibility(field.key)}
                          aria-label={
                            isVisible
                              ? `Hide ${field.label}`
                              : `Show ${field.label}`
                          }
                          className="absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {isVisible ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>

                    {field.helperText && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {field.helperText}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Step-by-step Mini Guide */}
            {activeProvider.guideSteps && (
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      {activeProvider.guideTitle ?? "Quick Setup Guide"}
                    </h5>
                  </div>
                  <ol className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                    {activeProvider.guideSteps.map((step, index) => (
                      <li key={step} className="flex items-start gap-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {index + 1}
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {activeProvider.guideUrl && (
                  <a
                    href={activeProvider.guideUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Open {activeProvider.guideUrlLabel}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Inline Test Result + Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="min-h-[28px] flex-1">
            {testResult && (
              <div
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  testResult.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                }`}
              >
                {testResult.type === "success" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{testResult.text}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {provider !== "SYSTEM_DEFAULT" && (
              <button
                type="button"
                disabled={!canManageSettings || isTesting || isSaving}
                onClick={handleTestConnection}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {isTesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlugZap className="h-3.5 w-3.5" />
                )}
                {isTesting ? "Testing..." : "Test Connection"}
              </button>
            )}

            <button
              type="submit"
              disabled={!canManageSettings || isTesting || isSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isSaving ? "Saving..." : "Save Storage Settings"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}

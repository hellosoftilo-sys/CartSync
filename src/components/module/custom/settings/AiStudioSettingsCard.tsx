"use client";

import React, { useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  ShieldAlert,
  Sparkles,
  Stamp,
  Trash2,
} from "lucide-react";
import {
  DEFAULT_AI_STUDIO_SETTINGS,
  STUDIO_BACKDROPS,
  fileToResizedDataUrl,
  hasConfiguredAiKey,
  loadAiStudioSettings,
  maskApiKey,
  saveAiStudioSettings,
  type AiProvider,
  type AiStudioSettings,
  type StudioBackdropId,
} from "../../../../lib/ai-studio-settings";
import { usePermission } from "../../../shared/PermissionProvider";

const PROVIDER_OPTIONS: {
  id: AiProvider;
  label: string;
  badge: string;
  placeholder: string;
  helper: string;
}[] = [
  {
    id: "gemini",
    label: "Google Gemini (Free Tier Available)",
    badge: "Free Tier Available",
    placeholder: "AIzaSy...",
    helper: "Uses Gemini image generation with your Google AI Studio key.",
  },
  {
    id: "openai",
    label: "OpenAI",
    badge: "BYOK",
    placeholder: "sk-proj-...",
    helper: "Uses OpenAI gpt-image-1 image editing with your OpenAI key.",
  },
];

const EMPTY_SUBSCRIBE = () => () => {};

export function AiStudioSettingsCard() {
  const { hasPermission } = usePermission();
  const canManageSettings = hasPermission("settings.manage");

  const isHydrated = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false
  );

  const [draftSettings, setDraftSettings] = useState<AiStudioSettings | null>(
    null
  );
  const [savedKeySnapshot, setSavedKeySnapshot] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const storedSettings = isHydrated
    ? loadAiStudioSettings()
    : DEFAULT_AI_STUDIO_SETTINGS;
  const settings = draftSettings ?? storedSettings;
  const effectiveSavedKey = savedKeySnapshot ?? storedSettings.apiKey;

  const updateDraft = (
    updater: (prev: AiStudioSettings) => AiStudioSettings
  ) => {
    setDraftSettings((prev) => updater(prev ?? storedSettings));
  };

  const activeProvider =
    PROVIDER_OPTIONS.find((p) => p.id === settings.provider) ??
    PROVIDER_OPTIONS[0];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSettings) return;
    const saved = saveAiStudioSettings(settings);
    setDraftSettings(saved);
    setSavedKeySnapshot(saved.apiKey);
    setShowKey(false);
    setStatusMessage({
      type: "success",
      text: saved.apiKey
        ? "AI Studio & Auto-Branding settings saved. Your API key is stored locally in this browser."
        : "AI Studio & Auto-Branding preferences saved.",
    });
  };

  const handleClearKey = () => {
    if (!canManageSettings) return;
    const updated = saveAiStudioSettings({ ...settings, apiKey: "" });
    setDraftSettings(updated);
    setSavedKeySnapshot("");
    setShowKey(false);
    setStatusMessage({
      type: "success",
      text: "Saved API key cleared.",
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canManageSettings) return;
    setIsUploadingLogo(true);
    setStatusMessage(null);
    try {
      const dataUrl = await fileToResizedDataUrl(file, 512);
      const next = { ...settings, storeLogoDataUrl: dataUrl };
      setDraftSettings(next);
      saveAiStudioSettings(next);
      setStatusMessage({
        type: "success",
        text: "Store logo uploaded and saved for auto-watermarking.",
      });
    } catch (err) {
      setStatusMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed to process store logo image.",
      });
    } finally {
      setIsUploadingLogo(false);
      e.target.value = "";
    }
  };

  const handleRemoveLogo = () => {
    if (!canManageSettings) return;
    const next = { ...settings, storeLogoDataUrl: "" };
    setDraftSettings(next);
    saveAiStudioSettings(next);
    setStatusMessage({
      type: "success",
      text: "Store logo removed.",
    });
  };

  const isKeySaved =
    isHydrated &&
    hasConfiguredAiKey({ ...settings, apiKey: effectiveSavedKey });

  return (
    <section
      id="ai-studio"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                AI Studio &amp; Auto-Branding
              </h3>
              {isKeySaved && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Key Saved ({maskApiKey(effectiveSavedKey)})
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Bring Your Own Key (BYOK) to transform raw garment photos into
              studio-grade product shots with automatic store logo watermarking.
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

      {statusMessage && (
        <div
          className={`mt-4 rounded-lg border px-3 py-2 text-xs font-medium ${
            statusMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      <form onSubmit={handleSave} className="mt-5 space-y-6">
        {/* AI Provider & API Key */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              AI Provider
            </label>
            <div className="grid gap-2.5">
              {PROVIDER_OPTIONS.map((option) => {
                const selected = settings.provider === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() =>
                      updateDraft((prev) => ({ ...prev, provider: option.id }))
                    }
                    className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5 ring-1 ring-[var(--color-primary)]"
                        : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {option.label}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {option.helper}
                      </p>
                    </div>
                    <span
                      className={`ml-3 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        option.id === "gemini"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {option.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* API Key */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="ai-studio-api-key"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
              >
                {activeProvider.id === "gemini"
                  ? "Google Gemini API Key"
                  : "OpenAI API Key"}
              </label>
              {isKeySaved && canManageSettings && (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
                >
                  Clear Saved Key
                </button>
              )}
            </div>

            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="ai-studio-api-key"
                type={showKey ? "text" : "password"}
                value={settings.apiKey}
                disabled={!canManageSettings}
                onChange={(e) =>
                  updateDraft((prev) => ({ ...prev, apiKey: e.target.value }))
                }
                placeholder={activeProvider.placeholder}
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-10 font-mono text-sm text-slate-900 focus:border-[var(--color-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>

            {isKeySaved ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Saved key:{" "}
                <code className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] dark:bg-emerald-950/50">
                  {maskApiKey(effectiveSavedKey)}
                </code>
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Paste your API key above and click Save to enable AI Studio
                enhancement on garment photos.
              </p>
            )}
          </div>
        </div>

        {/* Default Studio Backdrop Style */}
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Default Studio Backdrop Style
          </label>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {STUDIO_BACKDROPS.map((backdrop) => {
              const selected = settings.backdropStyle === backdrop.id;
              return (
                <button
                  key={backdrop.id}
                  type="button"
                  disabled={!canManageSettings}
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      backdropStyle: backdrop.id as StudioBackdropId,
                    }))
                  }
                  className={`flex flex-col rounded-xl border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? "border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/30"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                  }`}
                >
                  <div
                    className={`mb-2.5 h-12 w-full rounded-lg border ${backdrop.previewClass}`}
                  />
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {backdrop.label}
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {backdrop.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Store Logo & Auto-Watermark */}
        <div className="grid gap-5 border-t border-slate-100 pt-5 dark:border-slate-800 lg:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Store Logo (For Auto-Watermark)
            </label>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-800">
                {settings.storeLogoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.storeLogoDataUrl}
                    alt="Store Logo"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-slate-400" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label
                  className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 ${
                    !canManageSettings || isUploadingLogo
                      ? "cursor-not-allowed opacity-50"
                      : "cursor-pointer"
                  }`}
                >
                  <ImagePlus className="h-4 w-4" />
                  {isUploadingLogo
                    ? "Processing..."
                    : settings.storeLogoDataUrl
                      ? "Replace Logo"
                      : "Upload Store Logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    disabled={!canManageSettings || isUploadingLogo}
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>

                {settings.storeLogoDataUrl && canManageSettings && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Transparent PNG or SVG works best. Placed cleanly in the
              bottom-right corner of enhanced photos.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                <Stamp className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Auto-Watermark Store Logo
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Automatically overlay your Store Logo on AI-enhanced garment
                  images.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.autoWatermark}
              aria-label="Toggle Auto-Watermark Store Logo"
              disabled={!canManageSettings}
              onClick={() =>
                updateDraft((prev) => ({
                  ...prev,
                  autoWatermark: !prev.autoWatermark,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                settings.autoWatermark
                  ? "bg-[var(--color-primary)]"
                  : "bg-slate-200 dark:bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.autoWatermark ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!canManageSettings}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            Save AI Studio Settings
          </button>
        </div>
      </form>
    </section>
  );
}

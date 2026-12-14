"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
  Stamp,
  X,
} from "lucide-react";
import {
  STUDIO_BACKDROPS,
  applyStoreLogoWatermark,
  dataUrlToFile,
  getBackdropOption,
  prepareImageForUpload,
  type AiStudioSettings,
  type StudioBackdropId,
} from "../../../../lib/ai-studio-settings";
import {
  aiEnhanceProductImageAction,
  aiEnhanceProductImageFromUrlAction,
  uploadMediaAction,
} from "../../../../services/commerce/catalog.service";

export interface AiStudioEnhanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  rawImageUrl: string;
  productName?: string;
  color?: string;
  settings: AiStudioSettings;
  onApply: (appliedUrl: string) => void;
}

export function AiStudioEnhanceModal({
  isOpen,
  onClose,
  rawImageUrl,
  productName,
  color,
  settings,
  onApply,
}: AiStudioEnhanceModalProps) {
  const [selectedBackdrop, setSelectedBackdrop] = useState<StudioBackdropId>(
    settings.backdropStyle
  );
  const [enhancedImageUrl, setEnhancedImageUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watermarkApplied, setWatermarkApplied] = useState(false);

  const runEnhancement = useCallback(
    async (backdrop: StudioBackdropId) => {
      if (!rawImageUrl) return;
      setIsGenerating(true);
      setError(null);
      setWatermarkApplied(false);

      try {
        let finalImage: string;

        if (settings.apiKey.trim()) {
          const res = await fetch("/api/ai-studio/enhance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageSource: rawImageUrl,
              provider: settings.provider,
              apiKey: settings.apiKey,
              backdropStyle: backdrop,
              productName,
              color,
            }),
          });

          const payload = (await res.json().catch(() => null)) as {
            success?: boolean;
            message?: string;
            data?: { enhancedDataUrl?: string };
          } | null;

          if (!res.ok || !payload?.success || !payload.data?.enhancedDataUrl) {
            throw new Error(
              payload?.message || "Failed to generate AI studio image."
            );
          }

          finalImage = payload.data.enhancedDataUrl;
        } else {
          const backendRes = rawImageUrl.startsWith("data:")
            ? await (async () => {
                const rawFile = dataUrlToFile(
                  rawImageUrl,
                  `garment-${Date.now()}.png`
                );
                const readyFile = await prepareImageForUpload(rawFile);
                const formData = new FormData();
                formData.append("file", readyFile);
                return aiEnhanceProductImageAction(formData);
              })()
            : await aiEnhanceProductImageFromUrlAction(rawImageUrl);

          if (!backendRes.success || !backendRes.data?.enhancedUrl) {
            throw new Error(
              backendRes.message || "Failed to enhance product image."
            );
          }

          finalImage = backendRes.data.enhancedUrl;
        }

        if (settings.autoWatermark && settings.storeLogoDataUrl) {
          try {
            finalImage = await applyStoreLogoWatermark(
              finalImage,
              settings.storeLogoDataUrl
            );
            setWatermarkApplied(true);
          } catch {
            // Remote image without CORS headers cannot be drawn onto Canvas;
            // keep the hosted enhancedUrl intact.
          }
        }

        setEnhancedImageUrl(finalImage);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unexpected error during AI Studio enhancement."
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [
      rawImageUrl,
      settings.apiKey,
      settings.provider,
      settings.autoWatermark,
      settings.storeLogoDataUrl,
      productName,
      color,
    ]
  );

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      void runEnhancement(settings.backdropStyle);
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, settings.backdropStyle, runEnhancement]);

  if (!isOpen) return null;

  const handleApplyToProduct = async () => {
    if (!enhancedImageUrl) return;
    setIsApplying(true);
    setError(null);
    try {
      if (!enhancedImageUrl.startsWith("data:")) {
        onApply(enhancedImageUrl);
        onClose();
        return;
      }

      const rawFile = dataUrlToFile(
        enhancedImageUrl,
        `studio-garment-${Date.now()}.png`
      );
      const readyFile = await prepareImageForUpload(rawFile);
      const formData = new FormData();
      formData.append("file", readyFile);
      formData.append("folder", "products");
      const uploadRes = await uploadMediaAction(formData, "products");
      if (uploadRes.success && uploadRes.data?.url) {
        onApply(uploadRes.data.url);
        onClose();
      } else {
        setError(
          uploadRes.message ||
            "Failed to upload enhanced image. Please try again."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to upload enhanced image. Please try again."
      );
    } finally {
      setIsApplying(false);
    }
  };

  const activeBackdrop = getBackdropOption(selectedBackdrop);
  const providerLabel = !settings.apiKey.trim()
    ? "CartSync AI Studio"
    : settings.provider === "openai"
      ? "OpenAI"
      : "Google Gemini";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={() => !isGenerating && !isApplying && onClose()}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                AI Studio Enhance — Before vs. After
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Provider: <span className="font-medium">{providerLabel}</span>{" "}
                • Backdrop:{" "}
                <span className="font-medium">{activeBackdrop.label}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating || isApplying}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* Backdrop Switcher Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Backdrop:
              </span>
              {STUDIO_BACKDROPS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  disabled={isGenerating || isApplying}
                  onClick={() => setSelectedBackdrop(b.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                    selectedBackdrop === b.id
                      ? "bg-[var(--color-primary)] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isGenerating || isApplying}
              onClick={() => runEnhancement(selectedBackdrop)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isGenerating ? "animate-spin" : ""}`}
              />
              {isGenerating ? "Enhancing..." : "Regenerate"}
            </button>
          </div>

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <span>{error}</span>
              <Link
                href="/admin/settings#ai-studio"
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <Settings className="h-3.5 w-3.5" />
                Check AI Studio Settings
              </Link>
            </div>
          )}

          {/* Before vs. After Comparison Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            {/* BEFORE */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Before (Raw Photo)
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                  Original
                </span>
              </div>
              <div className="flex aspect-square items-center justify-center p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={rawImageUrl}
                  alt="Raw garment photo"
                  className="max-h-full max-w-full rounded-lg object-contain"
                />
              </div>
            </div>

            {/* AFTER */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-violet-200 bg-slate-50 dark:border-violet-900/50 dark:bg-slate-950">
              <div className="flex items-center justify-between border-b border-violet-100 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-400">
                  After (AI Studio)
                </span>
                <div className="flex items-center gap-1.5">
                  {watermarkApplied && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      <Stamp className="h-3 w-3" />
                      Logo Watermarked
                    </span>
                  )}
                  <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                    {activeBackdrop.label}
                  </span>
                </div>
              </div>

              <div className="flex aspect-square items-center justify-center p-3">
                {isGenerating ? (
                  <div className="flex flex-col items-center gap-3 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        Rendering studio shot...
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Applying {activeBackdrop.label} lighting
                        {settings.autoWatermark && settings.storeLogoDataUrl
                          ? " & Store Logo watermark"
                          : ""}
                      </p>
                    </div>
                  </div>
                ) : enhancedImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={enhancedImageUrl}
                    alt="AI Studio enhanced garment"
                    className="max-h-full max-w-full rounded-lg object-contain shadow-xs"
                  />
                ) : (
                  <p className="text-xs text-slate-400">
                    Enhanced preview will appear here.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Happy with the result? Click Apply to set this as the product
            image.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isGenerating || isApplying}
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!enhancedImageUrl || isGenerating || isApplying}
              onClick={handleApplyToProduct}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isApplying ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Applying...
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Apply to Product
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Download, PlusSquare, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const DISMISS_STORAGE_KEY = "cartsync_pwa_prompt_dismissed_v1";

export interface PwaInstallPromptProps {
  /** Render compactly inside mobile header/menu or drawer */
  variant?: "banner" | "pill";
}

export function PwaInstallPrompt({ variant = "banner" }: PwaInstallPromptProps) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let active = true;
    const standaloneMatch =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    let wasDismissed = false;
    try {
      wasDismissed = sessionStorage.getItem(DISMISS_STORAGE_KEY) === "1";
    } catch {
      wasDismissed = false;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua);

    Promise.resolve().then(() => {
      if (!active) return;
      setIsStandalone(standaloneMatch);
      setDismissed(wasDismissed);
      setIsIosSafari(isIos && isSafari && !standaloneMatch);
    });

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      active = false;
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setShowIosGuide(false);
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage failures
    }
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setIsStandalone(true);
      }
      return;
    }

    if (isIosSafari) {
      setShowIosGuide((prev) => !prev);
    }
  };

  if (isStandalone || dismissed) return null;
  if (!deferredPrompt && !isIosSafari) return null;

  if (variant === "pill") {
    return (
      <div className="relative">
        <div className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/95 px-2.5 py-1 text-xs font-semibold text-blue-700 shadow-xs dark:border-blue-800/70 dark:bg-blue-950/70 dark:text-blue-200">
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex items-center gap-1.5 active:scale-[0.98] transition-transform"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Install App</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install prompt"
            className="rounded-full p-0.5 text-blue-500 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        {showIosGuide && isIosSafari && (
          <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
            <p className="font-semibold text-slate-900 dark:text-white">
              Install CartSync on iOS
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-1 text-slate-600 dark:text-slate-300">
              Tap <Share className="inline h-3.5 w-3.5 text-blue-600" />{" "}
              <strong>Share</strong> then{" "}
              <PlusSquare className="inline h-3.5 w-3.5 text-blue-600" />{" "}
              <strong>Add to Home Screen</strong>.
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50 to-indigo-50/70 p-3 shadow-xs dark:border-blue-900/60 dark:from-blue-950/50 dark:to-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Smartphone className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
              Install CartSync App
            </p>
            <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
              {isIosSafari
                ? "Add to Home Screen for instant POS & Showroom access"
                : "Launch instantaneously from your home screen"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs active:scale-[0.98] transition-transform hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isIosSafari ? "How" : "Install"}</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/70 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showIosGuide && isIosSafari && (
        <div className="mt-2.5 rounded-xl border border-blue-100 bg-white/90 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-300">
          <span className="inline-flex flex-wrap items-center gap-1">
            Tap <Share className="inline h-3.5 w-3.5 text-blue-600" />{" "}
            <strong>Share</strong> in Safari, then choose{" "}
            <PlusSquare className="inline h-3.5 w-3.5 text-blue-600" />{" "}
            <strong>Add to Home Screen</strong>.
          </span>
        </div>
      )}
    </div>
  );
}

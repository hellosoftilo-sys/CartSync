"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  /** On md+ screens, render as a centered modal instead of a bottom sheet (default: true) */
  desktopModal?: boolean;
  /** Max width class for desktop modal (default: max-w-lg) */
  maxWidthClass?: string;
  /** Full height on mobile (e.g. for More drawer) */
  fullHeightMobile?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  desktopModal = true,
  maxWidthClass = "max-w-lg",
  fullHeightMobile = false,
  children,
  footer,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-[2px] ${
        desktopModal ? "md:items-center md:p-4" : ""
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title || "Dialog"}
    >
      <div
        className={`animate-pos-sheet-up flex w-full flex-col overflow-hidden bg-white shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-950 ${
          fullHeightMobile
            ? "max-h-[92dvh] rounded-t-3xl"
            : "max-h-[88dvh] rounded-t-3xl"
        } ${
          desktopModal
            ? `md:max-h-[85vh] ${maxWidthClass} md:rounded-2xl`
            : ""
        }`}
      >
        {/* Drag handle indicator (mobile) */}
        <div className="flex shrink-0 justify-center pt-2.5 pb-1 md:hidden">
          <div className="h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {(title || subtitle) && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800/80">
            <div className="min-w-0">
              {title && (
                <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 active:scale-95 transition-transform hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="scrollbar-thin flex-1 overflow-y-auto px-4 py-4">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-slate-100 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95">
            {footer}
          </div>
        )}
        {!footer && (
          <div className="h-[env(safe-area-inset-bottom)] shrink-0 md:hidden" />
        )}
      </div>
    </div>
  );
}

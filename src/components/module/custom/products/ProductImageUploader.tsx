"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, RefreshCw, Sparkles, UploadCloud, X } from "lucide-react";

export interface ProductImageUploaderProps {
  imageUrl: string;
  previewFallbackUrl?: string | null;
  isUploading: boolean;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
  onOpenAiStudio?: () => void;
  onError?: (message: string) => void;
}

const ACCEPTED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export function ProductImageUploader({
  imageUrl,
  previewFallbackUrl,
  isUploading,
  onFileSelected,
  onRemove,
  onOpenAiStudio,
  onError,
}: ProductImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [isDragOver, setIsDragOver] = useState(false);

  const displayUrl = imageUrl.trim() || previewFallbackUrl || "";

  const validateAndEmitFile = (file?: File | null) => {
    if (!file) return;
    if (file.type && !ACCEPTED_TYPES.has(file.type.toLowerCase()) && !file.type.startsWith("image/")) {
      onError?.("Unsupported file format. Please upload a JPG, PNG, or WebP image.");
      return;
    }
    onFileSelected(file);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    if (!isUploading) {
      setIsDragOver(true);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
    if (!isUploading && !isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    if (isUploading) return;
    const file = e.dataTransfer?.files?.[0];
    validateAndEmitFile(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    validateAndEmitFile(file);
    inputEl.value = "";
  };

  const triggerFilePicker = () => {
    if (isUploading) return;
    fileInputRef.current?.click();
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={!displayUrl ? triggerFilePicker : undefined}
      role={!displayUrl ? "button" : undefined}
      tabIndex={!displayUrl ? 0 : undefined}
      onKeyDown={
        !displayUrl
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                triggerFilePicker();
              }
            }
          : undefined
      }
      aria-label="Garment photo drag and drop uploader"
      className={`group relative flex h-full min-h-[230px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl transition-all duration-200 ${
        displayUrl
          ? isDragOver
            ? "border-2 border-dashed border-blue-600 bg-blue-50/60 scale-[1.01] dark:bg-blue-950/30"
            : "border border-slate-200 bg-slate-50 shadow-xs dark:border-slate-700 dark:bg-slate-800/60"
          : isDragOver
            ? "cursor-pointer border-2 border-dashed border-blue-600 bg-blue-50/60 scale-[1.01] dark:bg-blue-950/30"
            : "cursor-pointer border-2 border-dashed border-slate-300 bg-slate-50/50 hover:border-blue-500 hover:bg-blue-50/30 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-blue-500 dark:hover:bg-blue-950/20"
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        disabled={isUploading}
        onChange={handleInputChange}
        className="hidden"
      />

      {displayUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={displayUrl}
            alt="Garment preview"
            className="h-full max-h-[270px] w-full object-cover"
          />

          {/* Floating top-right action pills */}
          <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              disabled={isUploading}
              onClick={(e) => {
                e.stopPropagation();
                triggerFilePicker();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-slate-900/75 px-3 py-1.5 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition hover:bg-slate-900 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Replace Image
            </button>

            {onOpenAiStudio && (
              <button
                type="button"
                disabled={isUploading}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenAiStudio();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                AI Studio Enhance
              </button>
            )}

            <button
              type="button"
              disabled={isUploading}
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              aria-label="Remove garment photo"
              title="Remove photo"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/30 bg-slate-900/75 text-white shadow-sm backdrop-blur-md transition hover:bg-red-600 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Drag-over overlay when replacing an existing image */}
          {isDragOver && !isUploading && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-blue-600/20 backdrop-blur-[2px]">
              <div className="rounded-xl border border-blue-500 bg-white/95 px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-md dark:bg-slate-900/95 dark:text-blue-300">
                Drop image to replace
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
          <div
            className={`mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border shadow-xs transition-colors ${
              isDragOver
                ? "border-blue-300 bg-blue-100 text-blue-700 dark:border-blue-800 dark:bg-blue-900/60 dark:text-blue-300"
                : "border-slate-200 bg-white text-slate-600 group-hover:border-blue-200 group-hover:text-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            {isDragOver ? (
              <UploadCloud className="h-6 w-6 animate-bounce" />
            ) : (
              <ImagePlus className="h-6 w-6" />
            )}
          </div>

          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {isDragOver
              ? "Drop image to upload"
              : "Drag & drop garment photo here, or click to browse"}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Supports JPG, PNG, WebP • Auto-uploaded to your configured CDN
          </p>
        </div>
      )}

      {/* Uploading Progress Overlay */}
      {isUploading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-slate-950/55 text-white backdrop-blur-xs">
          <Loader2 className="h-7 w-7 animate-spin text-white" />
          <span className="text-xs font-semibold tracking-wide">
            Uploading to CDN...
          </span>
        </div>
      )}
    </div>
  );
}

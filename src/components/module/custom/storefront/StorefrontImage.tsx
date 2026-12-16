"use client";

import React, { useState } from "react";
import { Shirt } from "lucide-react";

export interface StorefrontImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  placeholderClassName?: string;
  iconClassName?: string;
  loading?: "lazy" | "eager";
}

/**
 * Storefront product image with graceful fallback to a styled apparel placeholder
 * whenever `src` is missing or fails to load (`onError`).
 */
export function StorefrontImage({
  src,
  alt,
  className = "h-full w-full object-cover",
  placeholderClassName = "flex h-full w-full items-center justify-center bg-[#161618] text-[#9A958E]/35",
  iconClassName = "h-8 w-8",
  loading = "lazy",
}: StorefrontImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const trimmedSrc = src?.trim() || "";
  const showFallback = !trimmedSrc || failedSrc === trimmedSrc;

  if (showFallback) {
    return (
      <div className={placeholderClassName} aria-label={alt}>
        <Shirt className={iconClassName} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={trimmedSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => setFailedSrc(trimmedSrc)}
      className={className}
    />
  );
}

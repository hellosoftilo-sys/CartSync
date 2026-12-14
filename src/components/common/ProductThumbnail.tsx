"use client";

import React, { useState } from "react";
import { Package } from "lucide-react";

export interface ProductThumbnailProps {
  src?: string | null;
  alt: string;
  size?: number;
  className?: string;
  imgClassName?: string;
  iconClassName?: string;
}

export const ProductThumbnail = React.memo(function ProductThumbnail({
  src,
  alt,
  size = 44,
  className = "",
  imgClassName = "h-full w-full object-cover",
  iconClassName = "h-4 w-4 text-slate-400",
}: ProductThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (!showImage) {
    return (
      <div
        className={`flex items-center justify-center ${className}`}
        aria-label={alt}
      >
        <Package className={iconClassName} aria-hidden="true" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src!}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src ?? null)}
      className={imgClassName}
    />
  );
});

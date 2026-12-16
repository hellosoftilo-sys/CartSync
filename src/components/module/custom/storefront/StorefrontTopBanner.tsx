"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, Copy, Sparkles } from "lucide-react";
import {
  getStorefrontBannerAction,
  type IStorefrontBanner,
} from "../../../../services/commerce/marketing.service";

interface TimeRemaining {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getTimeRemaining(endsAt: string): TimeRemaining {
  const target = Date.parse(endsAt);
  if (Number.isNaN(target)) {
    return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalMs = Math.max(0, target - Date.now());
  const totalSeconds = Math.floor(totalMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { totalMs, days, hours, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export interface StorefrontTopBannerViewProps {
  banner: IStorefrontBanner;
  isPreview?: boolean;
}

export function StorefrontTopBannerView({
  banner,
  isPreview = false,
}: StorefrontTopBannerViewProps) {
  const [copied, setCopied] = useState(false);
  const [remaining, setRemaining] = useState<TimeRemaining | null>(null);

  useEffect(() => {
    const update = () => setRemaining(getTimeRemaining(banner.endsAt));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [banner.endsAt]);

  const isExpired = Boolean(banner.endsAt) && remaining !== null && remaining.totalMs <= 0;

  if (!isPreview && (!banner.isActive || isExpired)) {
    return null;
  }

  const handleCopyCode = async () => {
    const code = banner.couponCode?.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers / restricted contexts
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className={`relative bg-slate-900 px-3 py-2 text-white dark:bg-slate-950 ${
        isPreview ? "rounded-xl border border-slate-800" : "border-b border-slate-800"
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs">
        {banner.badgeText?.trim() && (
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-xs">
            <Sparkles className="h-3 w-3" />
            {banner.badgeText}
          </span>
        )}

        <span className="font-semibold text-slate-100">{banner.headline}</span>

        {banner.endsAt && remaining && remaining.totalMs > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-800/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300 ring-1 ring-slate-700">
            <Clock className="h-3 w-3 text-amber-400" />
            {remaining.days > 0 ? `${remaining.days}d ` : ""}
            {pad2(remaining.hours)}h:{pad2(remaining.minutes)}m:{pad2(remaining.seconds)}s
          </span>
        )}

        {banner.couponCode?.trim() && (
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 rounded-md border border-violet-400/40 bg-violet-500/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-violet-200 transition-colors hover:bg-violet-500/30"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                <span className="text-emerald-300">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy Code: {banner.couponCode.trim().toUpperCase()}</span>
              </>
            )}
          </button>
        )}

        {banner.ctaText?.trim() && banner.ctaLink?.trim() && (
          <Link
            href={isPreview ? "#" : banner.ctaLink}
            onClick={(e) => {
              if (isPreview) e.preventDefault();
            }}
            className="inline-flex items-center gap-1 font-bold text-amber-300 underline-offset-4 hover:text-amber-200 hover:underline"
          >
            {banner.ctaText}
            <ArrowRight className="h-3 w-3" />
          </Link>
        )}

        {isPreview && (!banner.isActive || isExpired) && (
          <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
            {!banner.isActive ? "Hidden on Storefront" : "Offer Expired"}
          </span>
        )}
      </div>
    </div>
  );
}

export function StorefrontTopBanner({
  initialBanner = null,
}: {
  initialBanner?: IStorefrontBanner | null;
}) {
  const [banner, setBanner] = useState<IStorefrontBanner | null>(initialBanner);

  useEffect(() => {
    let active = true;
    if (initialBanner) return;
    getStorefrontBannerAction()
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setBanner(res.data);
        }
      })
      .catch(() => {
        // Silently ignore if banner endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, [initialBanner]);

  if (!banner) return null;

  return <StorefrontTopBannerView banner={banner} />;
}

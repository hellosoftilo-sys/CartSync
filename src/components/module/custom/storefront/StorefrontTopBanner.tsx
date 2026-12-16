"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, Copy } from "lucide-react";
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

  const isExpired =
    Boolean(banner.endsAt) && remaining !== null && remaining.totalMs <= 0;

  // Fall back to default announcement strip if no banner is active (unless rendered in admin preview)
  if (!isPreview && (!banner.isActive || isExpired)) {
    return <DefaultAnnouncementStrip />;
  }

  const handleCopyCode = async () => {
    const code = banner.couponCode?.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className={`relative flex min-h-9 items-center justify-center bg-[#111113] px-4 py-1.5 text-[11px] tracking-[0.18em] uppercase text-[#C8A97E] ${
        isPreview
          ? "rounded-xl border border-white/10"
          : "border-b border-white/[0.06]"
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
        {banner.badgeText?.trim() && (
          <span className="rounded-full border border-[#C8A97E]/40 bg-[#C8A97E]/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-widest text-[#C8A97E]">
            {banner.badgeText}
          </span>
        )}

        <span className="font-medium text-[#C8A97E]">{banner.headline}</span>

        {banner.endsAt && remaining && remaining.totalMs > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0B0B0C] px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#F5F3EF]">
            <Clock className="h-3 w-3 text-[#C8A97E]" />
            {remaining.days > 0 ? `${remaining.days}d ` : ""}
            {pad2(remaining.hours)}h:{pad2(remaining.minutes)}m:
            {pad2(remaining.seconds)}s
          </span>
        )}

        {banner.couponCode?.trim() && (
          <button
            type="button"
            onClick={handleCopyCode}
            aria-label={`Copy promo code ${banner.couponCode.trim().toUpperCase()}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A97E]/50 bg-[#C8A97E]/15 px-3 py-0.5 font-mono text-[11px] font-semibold text-[#F5F3EF] transition-colors hover:bg-[#C8A97E] hover:text-[#0B0B0C]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3" />
                <span>Copied</span>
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
            className="inline-flex items-center gap-1 font-semibold text-[#F5F3EF] underline-offset-4 transition-colors hover:text-[#C8A97E] hover:underline"
          >
            {banner.ctaText}
            <ArrowRight className="h-3 w-3" />
          </Link>
        )}

        {isPreview && (!banner.isActive || isExpired) && (
          <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-rose-300">
            {!banner.isActive ? "Hidden on Storefront" : "Offer Expired"}
          </span>
        )}
      </div>
    </div>
  );
}

export function DefaultAnnouncementStrip() {
  return (
    <div className="flex h-9 w-full items-center justify-center overflow-hidden border-b border-white/[0.06] bg-[#111113] px-4 text-center text-[11px] tracking-[0.18em] uppercase text-[#C8A97E]">
      <p className="mx-auto w-full min-w-0 max-w-7xl truncate">
        NATIONWIDE CASH ON DELIVERY &bull; AUTHENTIC SHOWROOM COLLECTION
      </p>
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
        // Hide gracefully if banner endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, [initialBanner]);

  if (!banner) {
    return <DefaultAnnouncementStrip />;
  }

  return <StorefrontTopBannerView banner={banner} />;
}

"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Megaphone,
  MessageSquare,
  Send,
  Sparkles,
  Tag,
  Users,
  X,
} from "lucide-react";
import { formatBdt } from "../../../../lib/formatters";
import {
  sendWhatsAppCampaignAction,
  updateBannerAction,
  type AudienceSegmentKey,
  type DiscountType,
  type IAudiencesSummary,
  type ICampaignRecipient,
  type ICampaignRecord,
  type IStorefrontBanner,
} from "../../../../services/commerce/marketing.service";
import { StorefrontTopBannerView } from "../storefront/StorefrontTopBanner";

export interface CampaignsHubProps {
  initialBanner: IStorefrontBanner | null;
  initialAudiences: IAudiencesSummary | null;
  initialCampaigns: ICampaignRecord[];
}

interface MessageTemplateOption {
  key: string;
  label: string;
  badge: string;
  template: string;
  suggestedCode: string;
  suggestedDiscountType: DiscountType;
  suggestedDiscountValue: number;
}

const PRESET_TEMPLATES: MessageTemplateOption[] = [
  {
    key: "WIN_BACK_300",
    label: "Win-Back ৳300 Voucher",
    badge: "Best for Inactive",
    template:
      "Assalamu Alaikum {customer_name}! We miss you at our store. Enjoy Flat ৳300 OFF on your next order with code {coupon_code}. Shop now: {shop_url}",
    suggestedCode: "VIP300",
    suggestedDiscountType: "FLAT",
    suggestedDiscountValue: 300,
  },
  {
    key: "NEW_COLLECTION",
    label: "New Collection Arrival",
    badge: "VIP Favorite",
    template:
      "Hi {customer_name}, our newest collection has just dropped! As a valued customer, use code {coupon_code} for an exclusive reward at checkout: {shop_url}",
    suggestedCode: "NEW15",
    suggestedDiscountType: "PERCENT",
    suggestedDiscountValue: 15,
  },
  {
    key: "WEEKEND_FLASH",
    label: "Weekend Flash Sale",
    badge: "Urgency",
    template:
      "Flash Offer for {customer_name}! Grab your favorites this weekend and apply promo code {coupon_code} before it expires. Order online or visit our showroom: {shop_url}",
    suggestedCode: "FLASH200",
    suggestedDiscountType: "FLAT",
    suggestedDiscountValue: 200,
  },
];

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function fromDatetimeLocalValue(localVal: string): string {
  if (!localVal) return "";
  const date = new Date(localVal);
  if (Number.isNaN(date.getTime())) return localVal;
  return date.toISOString();
}

function defaultBannerState(initial: IStorefrontBanner | null): IStorefrontBanner {
  if (initial) return initial;
  const twoDaysLater = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
  return {
    headline: "Eid & Weekend Offer: Flat ৳300 Off!",
    badgeText: "FLASH OFFER",
    couponCode: "VIP300",
    endsAt: twoDaysLater,
    ctaText: "Shop Now",
    ctaLink: "/shop",
    isActive: true,
  };
}

function defaultExpiryDate(): string {
  const d = new Date(Date.now() + 7 * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function formatSegmentLabel(segment: string): string {
  switch (segment) {
    case "VIP_REPEAT":
      return "VIP Repeat Buyers";
    case "INACTIVE_60_DAYS":
      return "Inactive 60+ Days";
    case "ALL_CUSTOMERS":
      return "All Showroom & Online";
    default:
      return segment;
  }
}

export function CampaignsHub({
  initialBanner,
  initialAudiences,
  initialCampaigns,
}: CampaignsHubProps) {
  // Toast notification
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  // Card A: Banner Controller State
  const [bannerForm, setBannerForm] = useState<IStorefrontBanner>(() =>
    defaultBannerState(initialBanner)
  );
  const [isSavingBanner, setIsSavingBanner] = useState(false);

  const handlePublishBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerForm.headline.trim()) {
      showToast("error", "Banner headline is required.");
      return;
    }
    setIsSavingBanner(true);
    try {
      const payload: IStorefrontBanner = {
        ...bannerForm,
        headline: bannerForm.headline.trim(),
        badgeText: bannerForm.badgeText.trim(),
        couponCode: bannerForm.couponCode.trim().toUpperCase(),
        ctaText: bannerForm.ctaText.trim(),
        ctaLink: bannerForm.ctaLink.trim() || "/shop",
      };
      const res = await updateBannerAction(payload);
      if (!res.success) {
        showToast("error", res.message || "Failed to publish banner.");
        return;
      }
      if (res.data) {
        setBannerForm(res.data);
      }
      showToast(
        "success",
        payload.isActive
          ? "Storefront offer banner published live!"
          : "Storefront offer banner saved as hidden."
      );
    } finally {
      setIsSavingBanner(false);
    }
  };

  // Card B: WhatsApp Campaign State
  const [selectedSegment, setSelectedSegment] =
    useState<AudienceSegmentKey>("VIP_REPEAT");
  const [selectedTemplateKey, setSelectedTemplateKey] =
    useState<string>("WIN_BACK_300");
  const [messageTemplate, setMessageTemplate] = useState<string>(
    PRESET_TEMPLATES[0].template
  );
  const [couponCode, setCouponCode] = useState<string>("VIP300");
  const [discountType, setDiscountType] = useState<DiscountType>("FLAT");
  const [discountValue, setDiscountValue] = useState<string>("300");
  const [expiresAt, setExpiresAt] = useState<string>(() => defaultExpiryDate());
  const [isLaunching, setIsLaunching] = useState(false);

  // Campaign History & Quick-Send Queue Drawer
  const [campaigns, setCampaigns] =
    useState<ICampaignRecord[]>(initialCampaigns);
  const [queueOpen, setQueueOpen] = useState(false);
  const [activeQueueTitle, setActiveQueueTitle] = useState("");
  const [queueRecipients, setQueueRecipients] = useState<ICampaignRecipient[]>(
    []
  );
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});

  const audienceCards = useMemo(() => {
    const counts = {
      VIP_REPEAT: initialAudiences?.vipRepeatBuyers ?? 0,
      INACTIVE_60_DAYS: initialAudiences?.inactive60Days ?? 0,
      ALL_CUSTOMERS: initialAudiences?.allCustomers ?? 0,
    };

    if (Array.isArray(initialAudiences?.segments)) {
      for (const seg of initialAudiences.segments) {
        if (seg.key in counts) {
          counts[seg.key] = seg.count;
        }
      }
    }

    return [
      {
        key: "VIP_REPEAT" as AudienceSegmentKey,
        title: "VIP Repeat Buyers",
        subtitle: "High conversion",
        count: counts.VIP_REPEAT,
      },
      {
        key: "INACTIVE_60_DAYS" as AudienceSegmentKey,
        title: "Inactive 60+ Days",
        subtitle: "Win-back lost buyers",
        count: counts.INACTIVE_60_DAYS,
      },
      {
        key: "ALL_CUSTOMERS" as AudienceSegmentKey,
        title: "All Showroom & Online Customers",
        subtitle: "Full customer base",
        count: counts.ALL_CUSTOMERS,
      },
    ];
  }, [initialAudiences]);

  const handleSelectTemplate = (tpl: MessageTemplateOption) => {
    setSelectedTemplateKey(tpl.key);
    setMessageTemplate(tpl.template);
    setCouponCode(tpl.suggestedCode);
    setDiscountType(tpl.suggestedDiscountType);
    setDiscountValue(String(tpl.suggestedDiscountValue));
  };

  const insertVariable = (variable: string) => {
    setMessageTemplate((prev) =>
      prev.endsWith(" ") || prev.length === 0
        ? `${prev}${variable}`
        : `${prev} ${variable}`
    );
  };

  const handleLaunchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageTemplate.trim()) {
      showToast("error", "Message template cannot be empty.");
      return;
    }
    const cleanCode = couponCode.trim().toUpperCase();
    const numericDiscount = Number(discountValue) || 0;
    if (cleanCode && numericDiscount <= 0) {
      showToast("error", "Enter a valid discount value for the coupon.");
      return;
    }

    setIsLaunching(true);
    try {
      const res = await sendWhatsAppCampaignAction({
        segment: selectedSegment,
        messageTemplate: messageTemplate.trim(),
        couponCode: cleanCode || undefined,
        discountType: cleanCode ? discountType : undefined,
        discountValue: cleanCode ? numericDiscount : undefined,
        expiresAt:
          cleanCode && expiresAt
            ? new Date(`${expiresAt}T23:59:59`).toISOString()
            : undefined,
      });

      if (!res.success || !res.data) {
        showToast("error", res.message || "Failed to launch campaign.");
        return;
      }

      const { campaign, recipients } = res.data;
      const list = Array.isArray(recipients) ? recipients : [];
      setCampaigns((prev) => [
        { ...campaign, recipients: list },
        ...prev,
      ]);
      setActiveQueueTitle(
        `${formatSegmentLabel(selectedSegment)}${cleanCode ? ` • ${cleanCode}` : ""}`
      );
      setQueueRecipients(list);
      setSentIds({});
      setQueueOpen(true);
      showToast(
        "success",
        `Campaign ready! ${list.length} personalized WhatsApp messages queued.`
      );
    } finally {
      setIsLaunching(false);
    }
  };

  const handleOpenWhatsApp = (recipient: ICampaignRecipient) => {
    window.open(recipient.whatsappDeepLink, "_blank", "noopener,noreferrer");
  };

  const toggleMarkSent = (id: string) => {
    setSentIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sentCount = useMemo(
    () =>
      queueRecipients.filter((r) => sentIds[r.id] || r.status === "SENT").length,
    [queueRecipients, sentIds]
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            <Megaphone className="h-6 w-6 text-[var(--color-primary)]" />
            Growth &amp; Campaigns
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Control the live storefront offer banner and blast zero-fee WhatsApp
            campaigns to repeat customers.
          </p>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold shadow-sm ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Side-by-Side Cards */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Card A: Live Storefront Top Offer Banner Controller */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-violet-500" />
                Live Storefront Top Offer Banner
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Appears at the top of /shop, product pages, and online checkout.
              </p>
            </div>

            {/* Active / Hidden Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={bannerForm.isActive}
              onClick={() =>
                setBannerForm((prev) => ({ ...prev, isActive: !prev.isActive }))
              }
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                bannerForm.isActive
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  bannerForm.isActive ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {bannerForm.isActive ? "Active" : "Hidden"}
            </button>
          </div>

          {/* Live Preview Bar */}
          <div className="mb-5">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Live Preview (/shop)
            </span>
            <StorefrontTopBannerView banner={bannerForm} isPreview />
          </div>

          <form onSubmit={handlePublishBanner} className="space-y-4">
            <div>
              <label
                htmlFor="banner-headline"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Banner Headline *
              </label>
              <input
                id="banner-headline"
                type="text"
                required
                value={bannerForm.headline}
                onChange={(e) =>
                  setBannerForm((p) => ({ ...p, headline: e.target.value }))
                }
                placeholder="Eid & Weekend Offer: Flat ৳300 Off!"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="banner-badge"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Badge Text
                </label>
                <input
                  id="banner-badge"
                  type="text"
                  value={bannerForm.badgeText}
                  onChange={(e) =>
                    setBannerForm((p) => ({ ...p, badgeText: e.target.value }))
                  }
                  placeholder="FLASH OFFER"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="banner-coupon"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Promo Coupon Code
                </label>
                <input
                  id="banner-coupon"
                  type="text"
                  value={bannerForm.couponCode}
                  onChange={(e) =>
                    setBannerForm((p) => ({
                      ...p,
                      couponCode: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="VIP300"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm uppercase focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="banner-ends-at"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Offer Ends At
              </label>
              <input
                id="banner-ends-at"
                type="datetime-local"
                value={toDatetimeLocalValue(bannerForm.endsAt)}
                onChange={(e) =>
                  setBannerForm((p) => ({
                    ...p,
                    endsAt: fromDatetimeLocalValue(e.target.value),
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="banner-cta-text"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  CTA Button Text
                </label>
                <input
                  id="banner-cta-text"
                  type="text"
                  value={bannerForm.ctaText}
                  onChange={(e) =>
                    setBannerForm((p) => ({ ...p, ctaText: e.target.value }))
                  }
                  placeholder="Shop Now"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="banner-cta-link"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  CTA Button Link
                </label>
                <input
                  id="banner-cta-link"
                  type="text"
                  value={bannerForm.ctaLink}
                  onChange={(e) =>
                    setBannerForm((p) => ({ ...p, ctaLink: e.target.value }))
                  }
                  placeholder="/shop"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingBanner}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {isSavingBanner ? "Publishing..." : "Publish Banner Live"}
            </button>
          </form>
        </section>

        {/* Card B: WhatsApp Repeat-Customer Campaign Launcher */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <MessageSquare className="h-4 w-4 text-emerald-500" />
              WhatsApp Repeat-Customer Campaign
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Generate personalized WhatsApp deep links with zero API fees.
            </p>
          </div>

          <form onSubmit={handleLaunchCampaign} className="space-y-4">
            {/* Step 1: Select Target Audience */}
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Select Target Audience
              </span>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {audienceCards.map((aud) => {
                  const selected = selectedSegment === aud.key;
                  return (
                    <button
                      key={aud.key}
                      type="button"
                      onClick={() => setSelectedSegment(aud.key)}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500 dark:bg-emerald-950/30"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Users className="h-4 w-4 text-emerald-600" />
                        <span className="rounded-full bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-slate-800">
                          {aud.count}
                        </span>
                      </div>
                      <span className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                        {aud.title}
                      </span>
                      <span className="mt-0.5 text-[11px] italic text-slate-500">
                        {aud.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Quick Promo Coupon & Message Template */}
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Promo Coupon &amp; Message Template
              </span>

              <div className="mb-2.5 flex flex-wrap gap-2">
                {PRESET_TEMPLATES.map((tpl) => {
                  const active = selectedTemplateKey === tpl.key;
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "border-[var(--color-primary)] bg-blue-50 text-[var(--color-primary)] dark:bg-blue-950/40"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span>{tpl.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <label
                    htmlFor="campaign-coupon-code"
                    className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Coupon Code
                  </label>
                  <input
                    id="campaign-coupon-code"
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="VIP300"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs uppercase focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="campaign-discount-val"
                    className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Discount (Flat ৳ or %)
                  </label>
                  <div className="flex gap-1">
                    <select
                      aria-label="Discount type"
                      value={discountType}
                      onChange={(e) =>
                        setDiscountType(e.target.value as DiscountType)
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="FLAT">৳ Flat</option>
                      <option value="PERCENT">% Pct</option>
                    </select>
                    <input
                      id="campaign-discount-val"
                      type="number"
                      min={0}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="campaign-expiry"
                    className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Expiry Date
                  </label>
                  <input
                    id="campaign-expiry"
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="mt-3">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="campaign-message"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Message Template
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {["{customer_name}", "{coupon_code}", "{shop_url}"].map(
                      (v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => insertVariable(v)}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        >
                          +{v}
                        </button>
                      )
                    )}
                  </div>
                </div>
                <textarea
                  id="campaign-message"
                  rows={4}
                  required
                  value={messageTemplate}
                  onChange={(e) => setMessageTemplate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLaunching}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {isLaunching ? "Preparing Queue..." : "Launch Campaign"}
            </button>
          </form>
        </section>
      </div>

      {/* Campaign History Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Clock className="h-4 w-4 text-slate-400" />
              Campaign History
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Recent WhatsApp repeat-customer campaigns and promo coupons.
            </p>
          </div>
          {queueRecipients.length > 0 && (
            <button
              type="button"
              onClick={() => setQueueOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Reopen Active Queue ({sentCount}/{queueRecipients.length})
            </button>
          )}
        </div>

        {campaigns.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800">
            No campaigns launched yet. Select an audience above to generate your
            first WhatsApp dispatch queue.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Audience</th>
                  <th className="px-3 py-2.5">Coupon</th>
                  <th className="px-3 py-2.5">Discount</th>
                  <th className="px-3 py-2.5">Recipients</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {campaigns.map((camp) => (
                  <tr key={camp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-3 text-slate-500">
                      {new Date(camp.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-900 dark:text-white">
                      {formatSegmentLabel(camp.segment)}
                    </td>
                    <td className="px-3 py-3">
                      {camp.couponCode ? (
                        <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-2 py-0.5 font-mono font-bold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                          <Tag className="h-3 w-3" />
                          {camp.couponCode}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-semibold">
                      {camp.discountValue
                        ? camp.discountType === "PERCENT"
                          ? `${camp.discountValue}%`
                          : formatBdt(camp.discountValue)
                        : "—"}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold">
                      {camp.recipientCount}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {camp.recipients && camp.recipients.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveQueueTitle(
                              `${formatSegmentLabel(camp.segment)}${
                                camp.couponCode ? ` • ${camp.couponCode}` : ""
                              }`
                            );
                            setQueueRecipients(camp.recipients ?? []);
                            setQueueOpen(true);
                          }}
                          className="text-xs font-bold text-emerald-600 hover:underline"
                        >
                          Open Queue
                        </button>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {camp.status || "SENT"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Step 3: 1-Click WhatsApp Dispatch Drawer */}
      {queueOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="WhatsApp Quick-Send Queue"
        >
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <MessageSquare className="h-4 w-4 text-emerald-500" />
                  WhatsApp Quick-Send Queue
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeQueueTitle} &bull; {sentCount} / {queueRecipients.length} Sent
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQueueOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Close queue drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {queueRecipients.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800">
                  No customers matched this audience segment.
                </div>
              ) : (
                <ul className="space-y-3">
                  {queueRecipients.map((recipient) => {
                    const isSent =
                      Boolean(sentIds[recipient.id]) ||
                      recipient.status === "SENT";
                    return (
                      <li
                        key={recipient.id}
                        className={`rounded-xl border p-3.5 transition-colors ${
                          isSent
                            ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                            : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {recipient.customerName}
                            </p>
                            <p className="font-mono text-xs text-slate-500">
                              {recipient.phone}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleMarkSent(recipient.id)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                isSent
                                  ? "border-emerald-500 bg-emerald-600 text-white"
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              {isSent ? "Sent" : "Mark Sent"}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenWhatsApp(recipient)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              <span>Send on WhatsApp</span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="mt-2.5 rounded-lg bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                          {recipient.message}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

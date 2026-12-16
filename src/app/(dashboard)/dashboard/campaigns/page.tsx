import React, { Suspense } from "react";
import { CampaignsHub } from "../../../../components/module/custom/marketing/CampaignsHub";
import {
  getAdminBannerAction,
  getCampaignsHistoryAction,
  getMarketingAudiencesAction,
} from "../../../../services/commerce/marketing.service";

async function CampaignsLoader() {
  const [bannerRes, audiencesRes, campaignsRes] = await Promise.all([
    getAdminBannerAction(),
    getMarketingAudiencesAction(),
    getCampaignsHistoryAction(),
  ]);

  return (
    <CampaignsHub
      initialBanner={bannerRes.success ? bannerRes.data ?? null : null}
      initialAudiences={audiencesRes.success ? audiencesRes.data ?? null : null}
      initialCampaigns={
        campaignsRes.success && Array.isArray(campaignsRes.data)
          ? campaignsRes.data
          : []
      }
    />
  );
}

export default function CampaignsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="h-96 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-96 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      }
    >
      <CampaignsLoader />
    </Suspense>
  );
}

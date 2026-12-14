import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminTabsLayout } from "../../../../components/shared/AdminTabsLayout";
import { AiStudioSettingsCard } from "../../../../components/module/custom/settings/AiStudioSettingsCard";
import { DeadStockSettingsCard } from "../../../../components/module/custom/settings/DeadStockSettingsCard";
import { GeneralSettingsTabs } from "../../../../components/module/custom/settings/GeneralSettingsTabs";
import { SalesChannelsCard } from "../../../../components/module/custom/settings/SalesChannelsCard";
import { StorageSettingsCard } from "../../../../components/module/custom/settings/StorageSettingsCard";
import { siteConfig } from "../../../../config/site.config";
import { SIGNIN_ROUTE } from "../../../../lib/auth-utils";
import { getSessionUser } from "../../../../services/core/auth.service";
import { getChannelConfigAction } from "../../../../services/custom/channel.service";
import { getStoreSettingsAction } from "../../../../services/custom/settings.service";
import { getStorageSettingsAction } from "../../../../services/custom/storage.service";

async function SalesChannelsSection() {
  const res = await getChannelConfigAction();
  const initialConfig =
    res.success && res.data
      ? res.data
      : { enableStorefront: true, enablePosTerminal: true };

  return (
    <SalesChannelsCard
      initialConfig={initialConfig}
      loadError={!res.success ? res.message : null}
    />
  );
}

async function DeadStockSettingsSection() {
  const res = await getStoreSettingsAction();
  const initialSettings = res.data ?? {
    deadStockAlertDays: 60 as const,
    deadStockAlertEnabled: true,
  };

  return (
    <DeadStockSettingsCard
      initialSettings={initialSettings}
      loadError={!res.success ? res.message : null}
    />
  );
}

async function StorageSettingsSection() {
  const res = await getStorageSettingsAction();
  const initialSettings = res.data ?? {
    provider: "SYSTEM_DEFAULT" as const,
    isConfigured: false,
    verifiedAt: null,
    credentials: {},
    maskedCredentials: {},
    savedCredentialFields: [],
  };

  return (
    <StorageSettingsCard
      initialSettings={initialSettings}
      loadError={!res.success ? res.message : null}
    />
  );
}

export default async function AdminSettingsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect(SIGNIN_ROUTE);
  }

  const featureFlags = [
    {
      label: "Public Signup",
      enabled: siteConfig.features.allowPublicSignup,
      description: "Allow new users to register via /signup.",
    },
    {
      label: "User Portal",
      enabled: siteConfig.features.enableUserPortal,
      description: "Enable /user/* workspace routes for standard users.",
    },
    {
      label: "Public Landing Page",
      enabled: siteConfig.features.enablePublicLanding,
      description: "Expose public marketing landing page at /.",
    },
    {
      label: "Force Password Change",
      enabled: siteConfig.features.requirePasswordChangeOnFirstLogin,
      description: "Require password update on first login when flagged.",
    },
  ];

  return (
    <AdminTabsLayout hub="system">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            General Settings
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Workspace identity, branding, and feature configuration for{" "}
            {siteConfig.appName}.
          </p>
        </div>

        <GeneralSettingsTabs
          identitySection={
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Application Identity
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Configured via <code className="font-mono">src/config/site.config.ts</code>
                </p>

                <dl className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">App Name</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {siteConfig.appName}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">Namespace Slug</dt>
                    <dd className="font-mono text-xs text-slate-700 dark:text-slate-300">
                      {siteConfig.appSlug}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">Support Email</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {siteConfig.supportEmail}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">Default Theme</dt>
                    <dd className="capitalize font-medium text-slate-900 dark:text-slate-100">
                      {siteConfig.theme.defaultMode}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Feature Flags
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Active module toggles for this deployment.
                </p>

                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {featureFlags.map((flag) => (
                    <li
                      key={flag.label}
                      className="flex items-center justify-between gap-4 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {flag.label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {flag.description}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          flag.enabled
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {flag.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          }
          channelsSection={
            <Suspense
              fallback={
                <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              }
            >
              <SalesChannelsSection />
            </Suspense>
          }
          deadStockSection={
            <Suspense
              fallback={
                <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              }
            >
              <DeadStockSettingsSection />
            </Suspense>
          }
          storageSection={
            <Suspense
              fallback={
                <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              }
            >
              <StorageSettingsSection />
            </Suspense>
          }
          aiStudioSection={<AiStudioSettingsCard />}
        />
      </div>
    </AdminTabsLayout>
  );
}

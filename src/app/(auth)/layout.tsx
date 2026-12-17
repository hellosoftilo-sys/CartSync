import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "../../components/shared/ThemeToggle";
import { siteConfig } from "../../config/site.config";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const brandHref = siteConfig.features.enablePublicLanding ? "/" : "/signin";

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link
            href={brandHref}
            className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            {siteConfig.logoMarkUrl || siteConfig.logoUrl ? (
              <Image
                src={siteConfig.logoMarkUrl || siteConfig.logoUrl}
                alt={siteConfig.appName}
                width={36}
                height={36}
                unoptimized
                className="h-9 w-9 rounded-lg object-contain"
              />
            ) : (
              <span
                className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold text-white shadow-xs"
                style={{ backgroundColor: "var(--color-primary)" }}
              >
                {siteConfig.appName.slice(0, 2).toUpperCase()}
              </span>
            )}
            <span>{siteConfig.appName}</span>
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          {children}
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Need help?{" "}
          <a
            href={`mailto:${siteConfig.supportEmail}`}
            className="font-medium text-[var(--color-primary)] hover:underline"
          >
            {siteConfig.supportEmail}
          </a>
        </p>
      </div>
    </div>
  );
}

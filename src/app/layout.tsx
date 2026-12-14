import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { CSSProperties } from "react";
import { ThemeProvider } from "../components/shared/ThemeProvider";
import { ServiceWorkerRegistrar } from "../components/ServiceWorkerRegistrar";
import { siteConfig } from "../config/site.config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const isPublic = siteConfig.features.enablePublicLanding;

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  title: {
    default: siteConfig.appName,
    template: `%s | ${siteConfig.appName}`,
  },
  description: siteConfig.description,
  icons: {
    icon: siteConfig.faviconUrl,
  },
  manifest: "/manifest.json",
  robots: isPublic
    ? { index: true, follow: true }
    : { index: false, follow: false, nocache: true },
};

const themeVariables = {
  "--color-primary": siteConfig.theme.primaryColor,
  "--color-secondary": siteConfig.theme.secondaryColor,
  "--color-accent": siteConfig.theme.accentColor,
} as CSSProperties;

const themeInitScript = `(function(){try{var k=${JSON.stringify(
  `${siteConfig.appSlug}_theme_mode`
)},d=${JSON.stringify(siteConfig.theme.defaultMode)},a=${JSON.stringify(
  siteConfig.theme.allowModeToggle
)},m=a?localStorage.getItem(k):null,e=(m==="light"||m==="dark"||m==="system")?m:d,dark=e==="dark"||(e==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches),r=document.documentElement;r.classList.toggle("dark",dark);r.style.colorScheme=dark?"dark":"light";}catch(_){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  const initialDarkClass =
    siteConfig.theme.defaultMode === "dark" ? "dark" : "";

  return (
    <html
      lang="en"
      suppressHydrationWarning
      style={themeVariables}
      className={`${geistSans.variable} ${geistMono.variable} ${initialDarkClass} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ServiceWorkerRegistrar />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  Geist_Mono,
  Inter,
  Plus_Jakarta_Sans,
} from "next/font/google";
import type { CSSProperties } from "react";
import { ThemeProvider } from "../components/shared/ThemeProvider";
import { ToastProvider } from "../components/shared/ToastProvider";
import { ServiceWorkerRegistrar } from "../components/ServiceWorkerRegistrar";
import { siteConfig } from "../config/site.config";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const cormorantGaramond = Cormorant_Garamond({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const isPublic = siteConfig.features.enablePublicLanding;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  title: {
    default: siteConfig.appName,
    template: `%s | ${siteConfig.appName}`,
  },
  description: siteConfig.description,
  applicationName: "CartSync",
  icons: {
    icon: [
      { url: siteConfig.faviconUrl },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: siteConfig.faviconUrl }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: siteConfig.appName,
    title: siteConfig.appName,
    description: siteConfig.description,
    images: [
      {
        url: "/icons/og-image.png",
        width: 1200,
        height: 630,
        alt: `${siteConfig.appName} — ${siteConfig.tagline}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.appName,
    description: siteConfig.description,
    images: ["/icons/og-image.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CartSync",
  },
  formatDetection: {
    telephone: false,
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
      className={`${inter.variable} ${plusJakartaSans.variable} ${cormorantGaramond.variable} ${geistMono.variable} ${initialDarkClass} h-full antialiased`}
    >
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-blue-500/20">
        <ServiceWorkerRegistrar />
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

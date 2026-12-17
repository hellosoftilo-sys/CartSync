/**
 * ============================================================================
 *  SITE CONFIG — Single Source of Truth for Branding & Application Mode
 * ============================================================================
 *  Rebrand a client project or switch between Public SaaS mode and Private
 *  CRM/ERP/POS mode by editing ONLY this file. Never edit `core/` code per client.
 *
 *  ⚠️ This file is imported by both server code (proxy, layouts) and client
 *  components. Do NOT put secrets here — use environment variables instead.
 * ============================================================================
 */

export type ThemeMode = "light" | "dark" | "system";

export interface ISiteTheme {
  /** Any valid CSS color (hex, rgb, hsl, oklch). Injected as `--color-primary`. */
  primaryColor: string;
  /** Injected as `--color-secondary`. */
  secondaryColor: string;
  /** Injected as `--color-accent`. */
  accentColor: string;
  /** Initial color mode when no user preference is saved (or when locked). */
  defaultMode: ThemeMode;
  /** When `false`, locks the entire app to `defaultMode` and hides theme switchers. */
  allowModeToggle: boolean;
}

export interface ISiteFeatures {
  /** `false` → `/signup` redirects to `/signin` and signup links are hidden. */
  allowPublicSignup: boolean;
  /** `false` → `/user/*` routes are blocked and redirect to `/admin/dashboard`. */
  enableUserPortal: boolean;
  /** `false` → `/` redirects to `/signin` and the whole site is `noindex`. */
  enablePublicLanding: boolean;
  /** `true` → users with `mustChangePassword: true` are forced to `/change-password`. */
  requirePasswordChangeOnFirstLogin: boolean;
}

export interface ISiteConfig {
  /** Human-readable product name (page titles, emails, sidebar header). */
  appName: string;
  /** Brand tagline shown in storefront and headers. */
  tagline: string;
  /**
   * Machine-safe namespace used to prefix cookies & storage keys.
   * Use lowercase letters, digits and underscores only (e.g. "acme_crm").
   * MUST be unique per client project to avoid session collisions on
   * `localhost` or shared parent domains.
   */
  appSlug: string;
  description: string;
  /** Public URL of the deployed frontend (used for metadata/robots/sitemap). */
  siteUrl: string;
  logoUrl: string;
  logoMarkUrl: string;
  faviconUrl: string;
  supportEmail: string;
  theme: ISiteTheme;
  features: ISiteFeatures;
}

export const siteConfig: ISiteConfig = {
  // ── Identity & Branding ───────────────────────────────────────────────────
  appName: "CartSync",
  tagline: "One Stock. Every Channel.",
  appSlug: "CartSync",
  description:
    "One Stock. Every Channel. — Apparel & Clothing Retail POS, Size-Matrix Inventory & Storefront Platform.",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  logoUrl: "/logo.png",
  logoMarkUrl: "/logo-mark.png",
  faviconUrl: "/favicon.ico",
  supportEmail: "support@cartsync.io",

  // ── Theme (injected as CSS variables in the root layout) ─────────────────
  theme: {
    // Brand Palette (Executive Slate & Royal Blue default)
    primaryColor: "#2563eb",
    secondaryColor: "#0f172a",
    accentColor: "#0ea5e9",

    // Color Mode Governance
    defaultMode: "light",
    allowModeToggle: true,
  },

  // ── Feature Flags (application mode switch) ───────────────────────────────
  // Public SaaS preset : allowPublicSignup=true,  enableUserPortal=true,  enablePublicLanding=true
  // Private CRM preset : allowPublicSignup=false, enableUserPortal=false, enablePublicLanding=false
  features: {
    allowPublicSignup: false,
    enableUserPortal: false,
    enablePublicLanding: true,
    requirePasswordChangeOnFirstLogin: false,
  },
};

export default siteConfig;

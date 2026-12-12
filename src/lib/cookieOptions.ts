import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { siteConfig } from "../config/site.config";

/**
 * Normalize the slug so it is always a valid cookie-name token,
 * even if someone puts spaces/dashes/uppercase in `siteConfig.appSlug`.
 */
const normalizeSlug = (slug: string): string =>
  slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "") || "app";

export const COOKIE_PREFIX = normalizeSlug(siteConfig.appSlug);

/**
 * Cookie names used by THIS frontend (stored in the browser).
 * Namespaced with `siteConfig.appSlug` so multiple client projects running on
 * `localhost` or sharing a parent domain never overwrite each other's session.
 */
export const AUTH_COOKIE_NAMES = {
  accessToken: `${COOKIE_PREFIX}_access_token`,
  refreshToken: `${COOKIE_PREFIX}_refresh_token`,
} as const;

/**
 * Cookie names the BACKEND expects / emits (wire format).
 * The frontend translates between these and `AUTH_COOKIE_NAMES` in
 * `serverFetch.ts` and `backendAuth.ts`. Override via env if your backend differs.
 */
export const BACKEND_COOKIE_NAMES = {
  accessToken: process.env.BACKEND_ACCESS_COOKIE_NAME ?? "accessToken",
  refreshToken: process.env.BACKEND_REFRESH_COOKIE_NAME ?? "refreshToken",
} as const;

/** Fallback lifetimes (seconds) when the backend does not send Max-Age. */
export const DEFAULT_ACCESS_TOKEN_MAX_AGE = 60 * 60; // 1 hour
export const DEFAULT_REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 90; // 90 days

/**
 * Default options for auth cookies.
 * - httpOnly: tokens are never readable by client JS (XSS protection)
 * - sameSite "lax": cookies are first-party (set by this Next.js server), so
 *   "lax" gives CSRF protection while still allowing top-level navigations.
 * - domain: optional `COOKIE_DOMAIN` env to share a session across subdomains.
 */
export const getDefaultCookieOptions = (
  overrides: Partial<ResponseCookie> = {}
): Partial<ResponseCookie> => {
  const isProd = process.env.NODE_ENV === "production";
  const domain = process.env.COOKIE_DOMAIN;

  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    ...(domain ? { domain } : {}),
    ...overrides,
  };
};

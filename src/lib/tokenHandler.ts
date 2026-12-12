import { cookies } from "next/headers";
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { AUTH_COOKIE_NAMES, getDefaultCookieOptions } from "./cookieOptions";
import type { IAuthTokens } from "./backendAuth";

/**
 * Server-side cookie helpers (Server Components, Server Actions, Route Handlers).
 *
 * ⚠️ Intentionally NOT a `"use server"` module: that directive would expose
 * every export as a publicly callable Server Action, letting client JS read
 * httpOnly token values via `getCookies()`. Call these from your own
 * Server Actions (which must validate input) instead.
 *
 * Note: cookies can only be WRITTEN inside Server Actions / Route Handlers.
 * Writes from a Server Component render throw — callers should catch.
 */

export const setCookie = async (
  key: string,
  value: string,
  options: Partial<ResponseCookie> = {}
) => {
  const cookiesStore = await cookies();
  cookiesStore.set(key, value, getDefaultCookieOptions(options));
};

export const getCookies = async (key: string): Promise<string | null> => {
  const cookiesStore = await cookies();
  return cookiesStore.get(key)?.value || null;
};

export const deleteCookies = async (key: string) => {
  const cookiesStore = await cookies();
  cookiesStore.set(
    key,
    "",
    getDefaultCookieOptions({
      maxAge: 0,
      expires: new Date(0),
    })
  );
};

// ── Namespaced auth-token helpers ───────────────────────────────────────────

export const getAccessToken = () => getCookies(AUTH_COOKIE_NAMES.accessToken);

export const getRefreshToken = () => getCookies(AUTH_COOKIE_NAMES.refreshToken);

/**
 * Persist backend-issued tokens under the app-namespaced cookie names.
 * Use after login (see `extractAuthTokens()` in `backendAuth.ts`) and refresh.
 */
export const setAuthTokens = async (tokens: IAuthTokens) => {
  await setCookie(AUTH_COOKIE_NAMES.accessToken, tokens.accessToken, {
    maxAge: tokens.accessTokenMaxAge,
  });

  if (tokens.refreshToken) {
    await setCookie(AUTH_COOKIE_NAMES.refreshToken, tokens.refreshToken, {
      maxAge: tokens.refreshTokenMaxAge,
    });
  }
};

/** Remove both auth cookies (logout / invalid session). */
export const clearAuthTokens = async () => {
  await deleteCookies(AUTH_COOKIE_NAMES.accessToken);
  await deleteCookies(AUTH_COOKIE_NAMES.refreshToken);
};

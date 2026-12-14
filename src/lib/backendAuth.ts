import {
  BACKEND_COOKIE_NAMES,
  DEFAULT_ACCESS_TOKEN_MAX_AGE,
  DEFAULT_REFRESH_TOKEN_MAX_AGE,
} from "./cookieOptions";

/**
 * Runtime-agnostic backend auth helpers.
 * Safe to import from `proxy.ts`, Server Components, Route Handlers and
 * Server Actions (no `next/headers` usage here).
 */

export const BACKEND_URL =
  process.env.BACKEND_URL ?? process.env.NEXT_PUBLIC_BACKEND_URL;

export const REFRESH_TOKEN_ENDPOINT =
  process.env.BACKEND_REFRESH_ENDPOINT ?? "/auth/refresh-token";

export const buildBackendUrl = (endpoint: string): string | null => {
  if (!BACKEND_URL) return null;

  try {
    const normalizedBase = BACKEND_URL.endsWith("/")
      ? BACKEND_URL
      : `${BACKEND_URL}/`;
    let normalizedEndpoint = endpoint.startsWith("/")
      ? endpoint.slice(1)
      : endpoint;

    // Prevent duplicate `/api/v1/api/v1/...` when callers include the version prefix.
    if (normalizedBase.endsWith("/api/v1/")) {
      if (normalizedEndpoint.startsWith("api/v1/")) {
        normalizedEndpoint = normalizedEndpoint.slice("api/v1/".length);
      } else if (normalizedEndpoint === "api/v1") {
        normalizedEndpoint = "";
      }
    }

    return new URL(normalizedEndpoint, normalizedBase).toString();
  } catch {
    return null;
  }
};

export interface IParsedSetCookie {
  name: string;
  value: string;
  maxAge?: number;
}

/**
 * Parse a single `Set-Cookie` header value.
 * The first `name=value` pair is the cookie; the rest are attributes
 * (case-insensitive, e.g. `Max-Age` / `max-age`).
 */
export const parseSetCookie = (header: string): IParsedSetCookie | null => {
  const [pair, ...attributes] = header.split(";");
  const separatorIndex = pair.indexOf("=");
  if (separatorIndex <= 0) return null;

  const name = pair.slice(0, separatorIndex).trim();
  const value = decodeURIComponent(pair.slice(separatorIndex + 1).trim());
  const parsed: IParsedSetCookie = { name, value };

  for (const attribute of attributes) {
    const [rawKey, ...rest] = attribute.split("=");
    const key = rawKey.trim().toLowerCase();
    const attrValue = rest.join("=").trim();

    if (key === "max-age") {
      const maxAge = Number(attrValue);
      if (Number.isFinite(maxAge)) parsed.maxAge = maxAge;
    } else if (key === "expires" && parsed.maxAge === undefined) {
      const expiresAt = Date.parse(attrValue);
      if (!Number.isNaN(expiresAt)) {
        parsed.maxAge = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      }
    }
  }

  return parsed;
};

export interface IAuthTokens {
  accessToken: string;
  accessTokenMaxAge: number;
  refreshToken?: string;
  refreshTokenMaxAge?: number;
}

/**
 * Extract backend-issued auth tokens from a response's `Set-Cookie` headers
 * (and, as a fallback, from a JSON body shaped like `{ data: { accessToken, refreshToken } }`).
 * Used after login and token refresh to re-store tokens under the namespaced
 * frontend cookie names.
 */
export const extractAuthTokens = async (
  response: Response
): Promise<IAuthTokens | null> => {
  let accessToken: IParsedSetCookie | null = null;
  let refreshToken: IParsedSetCookie | null = null;

  for (const header of response.headers.getSetCookie?.() ?? []) {
    const cookie = parseSetCookie(header);
    if (!cookie?.value) continue;
    if (cookie.name === BACKEND_COOKIE_NAMES.accessToken) accessToken = cookie;
    if (cookie.name === BACKEND_COOKIE_NAMES.refreshToken) refreshToken = cookie;
  }

  if (!accessToken) {
    // Fallback: some backends return tokens in the JSON body.
    try {
      const body = (await response.clone().json()) as {
        data?: { accessToken?: unknown; refreshToken?: unknown };
        accessToken?: unknown;
        refreshToken?: unknown;
      };
      const source = body?.data ?? body;
      if (typeof source?.accessToken === "string") {
        accessToken = { name: BACKEND_COOKIE_NAMES.accessToken, value: source.accessToken };
      }
      if (typeof source?.refreshToken === "string") {
        refreshToken = { name: BACKEND_COOKIE_NAMES.refreshToken, value: source.refreshToken };
      }
    } catch {
      // Not JSON — nothing to extract.
    }
  }

  if (!accessToken) return null;

  return {
    accessToken: accessToken.value,
    accessTokenMaxAge: accessToken.maxAge ?? DEFAULT_ACCESS_TOKEN_MAX_AGE,
    refreshToken: refreshToken?.value,
    refreshTokenMaxAge: refreshToken
      ? refreshToken.maxAge ?? DEFAULT_REFRESH_TOKEN_MAX_AGE
      : undefined,
  };
};

/**
 * In-flight refresh de-duplication: when several parallel requests hit `401`
 * at the same time, only ONE refresh call is sent per refresh token. This
 * prevents refresh-token-rotation races that would log the user out.
 */
const inFlightRefreshes = new Map<string, Promise<IAuthTokens | null>>();

export const requestTokenRefresh = (
  refreshToken: string
): Promise<IAuthTokens | null> => {
  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) return existing;

  const refreshPromise = (async (): Promise<IAuthTokens | null> => {
    const requestUrl = buildBackendUrl(REFRESH_TOKEN_ENDPOINT);
    if (!requestUrl) return null;

    try {
      const response = await fetch(requestUrl, {
        method: "POST",
        headers: {
          Cookie: `${BACKEND_COOKIE_NAMES.refreshToken}=${refreshToken}`,
        },
        cache: "no-store",
      });
      if (!response.ok) return null;
      return await extractAuthTokens(response);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`Token refresh failed: ${message}`);
      return null;
    }
  })().finally(() => {
    inFlightRefreshes.delete(refreshToken);
  });

  inFlightRefreshes.set(refreshToken, refreshPromise);
  return refreshPromise;
};

import { BACKEND_COOKIE_NAMES } from "./cookieOptions";
import { buildBackendUrl, requestTokenRefresh } from "./backendAuth";
import { getAccessToken, getRefreshToken, setAuthTokens } from "./tokenHandler";

/**
 * Server-side fetch wrapper for the backend API.
 * - Reads tokens from the app-namespaced cookies (`<appSlug>_access_token` …)
 * - Forwards them to the backend using the backend's own cookie names
 * - On `401`, refreshes the access token once (de-duplicated) and retries
 */

interface ITokenOverride {
  accessToken: string | null;
  refreshToken: string | null;
}

const jsonErrorResponse = (status: number, message: string): Response =>
  new Response(JSON.stringify({ success: false, message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const buildAuthCookieHeader = (
  accessToken: string | null,
  refreshToken: string | null
): string | null => {
  const parts = [
    accessToken ? `${BACKEND_COOKIE_NAMES.accessToken}=${accessToken}` : null,
    refreshToken ? `${BACKEND_COOKIE_NAMES.refreshToken}=${refreshToken}` : null,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join("; ") : null;
};

const serverFetchHelper = async (
  endpoint: string,
  options: RequestInit,
  tokenOverride?: ITokenOverride
): Promise<Response> => {
  const { headers, ...restOptions } = options;
  const isRetry = Boolean(tokenOverride);

  const accessToken = tokenOverride ? tokenOverride.accessToken : await getAccessToken();
  const refreshToken = tokenOverride ? tokenOverride.refreshToken : await getRefreshToken();

  const requestUrl = buildBackendUrl(endpoint);
  if (!requestUrl) {
    console.error("Server fetch error: Backend URL is missing or invalid");
    return jsonErrorResponse(500, "Backend URL is missing or invalid");
  }

  const requestHeaders = new Headers(headers);
  if (restOptions.body instanceof FormData) {
    // Let fetch generate the multipart boundary automatically
    requestHeaders.delete("Content-Type");
  }
  const authCookieHeader = buildAuthCookieHeader(accessToken, refreshToken);
  if (authCookieHeader) {
    requestHeaders.set("Cookie", authCookieHeader);
  }

  try {
    const response = await fetch(requestUrl, {
      cache: "no-store",
      ...restOptions,
      headers: requestHeaders,
    });

    if (response.status === 401 && refreshToken && !isRetry) {
      const tokens = await requestTokenRefresh(refreshToken);

      if (tokens) {
        try {
          await setAuthTokens(tokens);
        } catch {
          // Cookies are read-only during Server Component render. The retry
          // below still succeeds; the proxy refreshes cookies on next navigation.
        }

        // Retry with the fresh token explicitly (do NOT re-read cookies,
        // as the write above may not be visible in this request).
        return serverFetchHelper(endpoint, options, {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken ?? refreshToken,
        });
      }
    }

    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Server fetch network error (${endpoint}): ${message}`);
    return jsonErrorResponse(503, "Failed to connect to backend service");
  }
};

export const serverFetch = {
  get: (endpoint: string, options: RequestInit = {}): Promise<Response> =>
    serverFetchHelper(endpoint, { ...options, method: "GET" }),

  post: (endpoint: string, options: RequestInit = {}): Promise<Response> =>
    serverFetchHelper(endpoint, { ...options, method: "POST" }),

  put: (endpoint: string, options: RequestInit = {}): Promise<Response> =>
    serverFetchHelper(endpoint, { ...options, method: "PUT" }),

  patch: (endpoint: string, options: RequestInit = {}): Promise<Response> =>
    serverFetchHelper(endpoint, { ...options, method: "PATCH" }),

  delete: (endpoint: string, options: RequestInit = {}): Promise<Response> =>
    serverFetchHelper(endpoint, { ...options, method: "DELETE" }),
};

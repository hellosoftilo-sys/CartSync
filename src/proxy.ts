import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  ADMIN_DASHBOARD_ROUTE,
  CHANGE_PASSWORD_ROUTE,
  SIGNIN_ROUTE,
  canAccessRoute,
  getDefaultDashboard,
  getRouteOwner,
  isAuthRoute,
  isLandingDisabledRoute,
  isSignupDisabledRoute,
  isUserPortalDisabledRoute,
  mustForcePasswordChange,
  normalizeAuthUser,
} from "./lib/auth-utils";
import { AUTH_COOKIE_NAMES, getDefaultCookieOptions } from "./lib/cookieOptions";
import { requestTokenRefresh, type IAuthTokens } from "./lib/backendAuth";
import { verifyAccessToken } from "./lib/jwtHandler";
import type { IAuthUser } from "./types/user";

/**
 * ============================================================================
 *  Route Guard (Next.js 16+ Proxy — runs on the Node.js runtime)
 * ============================================================================
 *  Order of checks:
 *   1. Landing toggle      (features.enablePublicLanding)
 *   2. Signup toggle       (features.allowPublicSignup)
 *   3. User portal toggle  (features.enableUserPortal)
 *   4. Auth & RBAC         (session, mustChangePassword, canAccessRoute)
 *
 *  ⚠️ Proxy is an optimistic first line of defense. Always re-check auth
 *  inside Server Actions / data fetching (the backend is the real authority).
 * ============================================================================
 */

interface ISession {
  user: IAuthUser | null;
  /** Tokens obtained via silent refresh — must be written to the response. */
  refreshedTokens: IAuthTokens | null;
  /** Cookies were present but unusable — must be cleared on the response. */
  clearCookies: boolean;
}

const resolveSession = async (
  request: NextRequest,
  allowRefresh: boolean
): Promise<ISession> => {
  const accessToken = request.cookies.get(AUTH_COOKIE_NAMES.accessToken)?.value;
  const refreshToken = request.cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value;

  if (!accessToken && !refreshToken) {
    return { user: null, refreshedTokens: null, clearCookies: false };
  }

  if (accessToken) {
    const verified = await verifyAccessToken(accessToken);
    if (verified.success) {
      const user = normalizeAuthUser(verified.payload);
      if (user) return { user, refreshedTokens: null, clearCookies: false };
    }
  }

  // Access token missing/expired → try a silent refresh (only where it matters,
  // and only when verification is actually configured).
  if (refreshToken && allowRefresh && process.env.JWT_ACCESS_SECRET) {
    const tokens = await requestTokenRefresh(refreshToken);
    if (tokens) {
      const verified = await verifyAccessToken(tokens.accessToken);
      const user = verified.success ? normalizeAuthUser(verified.payload) : null;
      if (user) return { user, refreshedTokens: tokens, clearCookies: false };
    }
  }

  // On non-refreshing routes keep cookies intact so a later protected
  // navigation can still refresh; otherwise drop the dead session.
  return { user: null, refreshedTokens: null, clearCookies: allowRefresh };
};

/** Persist refreshed tokens / clear dead cookies on any outgoing response. */
const applySessionCookies = (response: NextResponse, session: ISession): NextResponse => {
  if (session.refreshedTokens) {
    const { accessToken, accessTokenMaxAge, refreshToken, refreshTokenMaxAge } =
      session.refreshedTokens;
    response.cookies.set({
      name: AUTH_COOKIE_NAMES.accessToken,
      value: accessToken,
      ...getDefaultCookieOptions({ maxAge: accessTokenMaxAge }),
    });
    if (refreshToken) {
      response.cookies.set({
        name: AUTH_COOKIE_NAMES.refreshToken,
        value: refreshToken,
        ...getDefaultCookieOptions({ maxAge: refreshTokenMaxAge }),
      });
    }
  } else if (session.clearCookies) {
    const expired = getDefaultCookieOptions({ maxAge: 0, expires: new Date(0) });
    response.cookies.set({ name: AUTH_COOKIE_NAMES.accessToken, value: "", ...expired });
    response.cookies.set({ name: AUTH_COOKIE_NAMES.refreshToken, value: "", ...expired });
  }
  return response;
};

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const routeOwner = getRouteOwner(pathname);
  const onAuthRoute = isAuthRoute(pathname);

  // Silent refresh is only worth a backend round-trip where the session
  // decides the outcome (protected/auth routes and feature-gated redirects).
  const needsAuthoritativeSession =
    routeOwner !== null ||
    onAuthRoute ||
    isLandingDisabledRoute(pathname) ||
    isUserPortalDisabledRoute(pathname);

  const session = await resolveSession(request, needsAuthoritativeSession);
  const { user } = session;

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = new URL(path, request.url);
    if (params) {
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    }
    return applySessionCookies(NextResponse.redirect(url), session);
  };

  const homeFor = (u: IAuthUser) =>
    mustForcePasswordChange(u) ? CHANGE_PASSWORD_ROUTE : getDefaultDashboard(u.role);

  // ── 1. Landing Mode Check ──────────────────────────────────────────────────
  if (isLandingDisabledRoute(pathname)) {
    return redirectTo(user ? homeFor(user) : SIGNIN_ROUTE);
  }

  // ── 2. Signup Toggle Check ─────────────────────────────────────────────────
  if (isSignupDisabledRoute(pathname)) {
    return redirectTo(user ? homeFor(user) : SIGNIN_ROUTE);
  }

  // ── 3. User Portal Toggle Check ────────────────────────────────────────────
  if (isUserPortalDisabledRoute(pathname)) {
    return redirectTo(user ? homeFor(user) : ADMIN_DASHBOARD_ROUTE);
  }

  // ── 4a. Unauthenticated user on a protected route → /signin?callbackUrl=… ─
  if (!user) {
    if (routeOwner !== null) {
      return redirectTo(SIGNIN_ROUTE, { callbackUrl: `${pathname}${search}` });
    }
    return applySessionCookies(NextResponse.next(), session);
  }

  // ── 4b. Enforce mustChangePassword (before ANY other page) ─────────────────
  if (mustForcePasswordChange(user) && pathname !== CHANGE_PASSWORD_ROUTE) {
    return redirectTo(CHANGE_PASSWORD_ROUTE);
  }

  // ── 4c. Authenticated user on /signin, /signup … → dashboard ───────────────
  if (onAuthRoute) {
    return redirectTo(homeFor(user));
  }

  // ── 4d. Role-based access control ──────────────────────────────────────────
  if (!canAccessRoute(user.role, routeOwner)) {
    return redirectTo(getDefaultDashboard(user.role));
  }

  // ── Allowed. Forward refreshed tokens to downstream Server Components too ─
  if (session.refreshedTokens) {
    request.cookies.set(AUTH_COOKIE_NAMES.accessToken, session.refreshedTokens.accessToken);
    if (session.refreshedTokens.refreshToken) {
      request.cookies.set(AUTH_COOKIE_NAMES.refreshToken, session.refreshedTokens.refreshToken);
    }
    return applySessionCookies(
      NextResponse.next({ request: { headers: request.headers } }),
      session
    );
  }

  return applySessionCookies(NextResponse.next(), session);
}

export const config = {
  matcher: [
    /*
     * Run on all paths except:
     * - api routes, Next.js internals and image optimization
     * - metadata files (favicon, robots, sitemap, manifest)
     * - any file with an extension (public/ assets)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|.*\\.[\\w]+$).*)",
  ],
};

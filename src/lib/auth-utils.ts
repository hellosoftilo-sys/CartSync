import { siteConfig } from "../config/site.config";
import { IUserRole, type IAuthUser, type IJwtPayload } from "../types/user";

export type RouteConfig = {
  exact: string[];
  patterns: RegExp[];
};

export type RouteOwner = IUserRole | "COMMON" | null;

/** Well-known core routes */
export const SIGNIN_ROUTE = "/signin";
export const SIGNUP_ROUTE = "/signup";
export const CHANGE_PASSWORD_ROUTE = "/change-password";
export const MY_PROFILE_ROUTE = "/my-profile";
export const ADMIN_DASHBOARD_ROUTE = "/admin/dashboard";
export const USER_DASHBOARD_ROUTE = "/user/dashboard";
export const POS_ROUTE = "/pos";

export const DASHBOARD_MANAGEMENT_PERMISSIONS = [
  "analytics.view",
  "analytics.view_profit",
  "products.manage",
  "branches.manage",
  "users.manage",
  "settings.manage",
] as const;

export const hasPermission = (
  user: Pick<IAuthUser, "role" | "permissions"> | null | undefined,
  perm: string
): boolean => {
  if (!user) return false;
  if (user.role === IUserRole.SUPER_ADMIN) return true;
  if (user.permissions?.includes("*")) return true;
  return Boolean(user.permissions?.includes(perm));
};

export const hasDashboardManagementPermission = (
  user: Pick<IAuthUser, "role" | "permissions"> | null | undefined
): boolean => {
  if (!user) return false;
  if (user.role === IUserRole.SUPER_ADMIN) return true;
  return DASHBOARD_MANAGEMENT_PERMISSIONS.some((perm) =>
    hasPermission(user, perm)
  );
};

/**
 * 1. Public Auth Routes (লগইন করা ইউজার এই রাউটগুলোতে গেলে ড্যাশবোর্ডে রিডাইরেক্ট হবে)
 */
export const authRoutes: string[] = [
  SIGNIN_ROUTE,
  SIGNUP_ROUTE,
  "/forgot-password",
  "/reset-password",
];

/**
 * 2. Common Protected Routes (যেকোনো লগইন করা ইউজার এক্সেস করতে পারবে)
 */
export const commonProtectedRoutes: RouteConfig = {
  exact: [MY_PROFILE_ROUTE, "/settings", CHANGE_PASSWORD_ROUTE],
  patterns: [/^\/dashboard(\/.*)?$/, /^\/pos(\/.*)?$/, /^\/inventory(\/.*)?$/],
};

/**
 * 3. Role-Specific Protected Routes
 */
export const superAdminProtectedRoutes: RouteConfig = {
  exact: [],
  patterns: [
    /^\/admin\/dashboard\/admins(\/.*)?$/,
    /^\/admin\/dashboard\/settings(\/.*)?$/,
  ],
};

export const adminProtectedRoutes: RouteConfig = {
  exact: [],
  patterns: [/^\/admin(\/.*)?$/],
};

export const userProtectedRoutes: RouteConfig = {
  exact: [],
  patterns: [/^\/user(\/.*)?$/],
};

/**
 * Helper: does `pathname` equal `base` or live under it (`/user` → `/user/x`, not `/users`)?
 */
export const isPathUnder = (pathname: string, base: string): boolean =>
  pathname === base || pathname.startsWith(`${base}/`);

/**
 * Helper: Check if current path is an auth page
 */
export const isAuthRoute = (pathname: string): boolean => {
  return authRoutes.some((route) => isPathUnder(pathname, route));
};

/**
 * Helper: Match pathname against exact paths or regex patterns
 */
const isRouteMatches = (pathname: string, routes: RouteConfig): boolean => {
  if (routes.exact.includes(pathname)) {
    return true;
  }
  return routes.patterns.some((pattern) => pattern.test(pathname));
};

/**
 * Determine who owns a specific route
 * (লক্ষ্য করুন: বেশি স্পেসিফিক রোল যেমন SUPER_ADMIN আগে চেক করা হচ্ছে)
 */
export const getRouteOwner = (pathname: string): RouteOwner => {
  if (isRouteMatches(pathname, superAdminProtectedRoutes)) {
    return IUserRole.SUPER_ADMIN;
  }
  if (isRouteMatches(pathname, adminProtectedRoutes)) {
    return IUserRole.ADMIN;
  }
  if (isRouteMatches(pathname, userProtectedRoutes)) {
    return IUserRole.USER;
  }
  if (isRouteMatches(pathname, commonProtectedRoutes)) {
    return "COMMON";
  }

  return null; // Public route
};

/** Helper: does this route require an authenticated session? */
export const isProtectedRoute = (pathname: string): boolean =>
  getRouteOwner(pathname) !== null;

/**
 * Get default landing dashboard based on user role.
 * Respects `siteConfig.features.enableUserPortal`: when the user portal is
 * disabled, USER-role accounts land on their profile instead of a blocked
 * `/user/*` route (prevents redirect loops in Private CRM mode).
 */
export const getDefaultDashboard = (
  role: IUserRole,
  user?: Pick<IAuthUser, "role" | "permissions"> | null
): string => {
  if (
    user?.permissions &&
    !hasDashboardManagementPermission(user) &&
    hasPermission(user, "pos.checkout")
  ) {
    return POS_ROUTE;
  }

  switch (role) {
    case IUserRole.SUPER_ADMIN:
    case IUserRole.ADMIN:
      return ADMIN_DASHBOARD_ROUTE;

    case IUserRole.USER:
      return siteConfig.features.enableUserPortal
        ? USER_DASHBOARD_ROUTE
        : MY_PROFILE_ROUTE;

    default:
      return SIGNIN_ROUTE;
  }
};

/**
 * Check if a user role has permission to access the route owner
 */
export const canAccessRoute = (
  role: IUserRole,
  routeOwner: RouteOwner
): boolean => {
  // Public routes are accessible to everyone
  if (routeOwner === null) {
    return true;
  }

  switch (routeOwner) {
    case "COMMON":
      return true;

    case IUserRole.SUPER_ADMIN:
      return role === IUserRole.SUPER_ADMIN;

    case IUserRole.ADMIN:
      return role === IUserRole.ADMIN || role === IUserRole.SUPER_ADMIN;

    case IUserRole.USER:
      return role === IUserRole.USER;

    default:
      return false;
  }
};

// ── Feature-flag aware route checks (driven by siteConfig.features) ─────────

/** `/signup` is disabled when public signup is turned off. */
export const isSignupDisabledRoute = (pathname: string): boolean =>
  !siteConfig.features.allowPublicSignup && isPathUnder(pathname, SIGNUP_ROUTE);

/** `/user/*` is disabled when the user portal is turned off. */
export const isUserPortalDisabledRoute = (pathname: string): boolean =>
  !siteConfig.features.enableUserPortal && isPathUnder(pathname, "/user");

/** `/` is disabled when the public landing page is turned off. */
export const isLandingDisabledRoute = (pathname: string): boolean =>
  !siteConfig.features.enablePublicLanding && pathname === "/";

/** Should this user be forced to `/change-password` right now? */
export const mustForcePasswordChange = (
  user: Pick<IAuthUser, "mustChangePassword"> | null | undefined
): boolean =>
  Boolean(
    siteConfig.features.requirePasswordChangeOnFirstLogin &&
      user?.mustChangePassword === true
  );

// ── Session helpers ─────────────────────────────────────────────────────────

const isUserRole = (value: unknown): value is IUserRole =>
  typeof value === "string" &&
  (Object.values(IUserRole) as string[]).includes(value);

/**
 * Normalize a raw backend JWT payload into `IAuthUser`.
 * Returns `null` when the payload lacks an id or a known role.
 */
export const normalizeAuthUser = (payload: IJwtPayload): IAuthUser | null => {
  const id = payload.id ?? payload.userId ?? payload.sub;
  if (!id || !isUserRole(payload.role)) return null;

  return {
    id,
    name: payload.name ?? "",
    email: payload.email ?? "",
    role: payload.role,
    avatar: payload.avatar,
    branchId: payload.branchId ?? null,
    mustChangePassword: payload.mustChangePassword === true,
    permissions: Array.isArray(payload.permissions)
      ? payload.permissions
      : undefined,
  };
};

/**
 * Validate a `callbackUrl` to prevent open redirects. Only same-origin,
 * absolute paths are accepted, and the role must be allowed to access them.
 * Falls back to the role's default dashboard.
 */
export const getSafeRedirectPath = (
  callbackUrl: string | null | undefined,
  role: IUserRole,
  user?: Pick<IAuthUser, "role" | "permissions"> | null
): string => {
  const fallback = getDefaultDashboard(role, user);
  if (!callbackUrl) return fallback;
  if (!callbackUrl.startsWith("/") || callbackUrl.startsWith("//") || callbackUrl.includes("\\")) {
    return fallback;
  }

  const pathname = callbackUrl.split(/[?#]/)[0];
  if (
    isAuthRoute(pathname) ||
    isUserPortalDisabledRoute(pathname) ||
    !canAccessRoute(role, getRouteOwner(pathname))
  ) {
    return fallback;
  }

  return callbackUrl;
};

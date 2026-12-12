"use server";

import { redirect } from "next/navigation";
import { connection } from "next/server";
import { siteConfig } from "../../config/site.config";
import {
  SIGNIN_ROUTE,
  getDefaultDashboard,
  normalizeAuthUser,
} from "../../lib/auth-utils";
import { extractAuthTokens, requestTokenRefresh } from "../../lib/backendAuth";
import { verifyAccessToken } from "../../lib/jwtHandler";
import { serverFetch } from "../../lib/serverFetch";
import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from "../../lib/tokenHandler";
import type { IAuthUser } from "../../types/user";
import { parseApiResponse, type IApiResponse } from "./api.types";

/**
 * Read the current authenticated user from the namespaced access token cookie.
 * Falls back to a silent refresh if the access token is missing/expired.
 */
export const getSessionUser = async (): Promise<IAuthUser | null> => {
  await connection();
  const accessToken = await getAccessToken();
  if (accessToken) {
    const verified = await verifyAccessToken(accessToken);
    if (verified.success) {
      const user = normalizeAuthUser(verified.payload);
      if (user) return user;
    }
  }

  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    const tokens = await requestTokenRefresh(refreshToken);
    if (tokens) {
      try {
        await setAuthTokens(tokens);
      } catch {
        // Ignore read-only cookie errors during Server Component render
      }
      const verified = await verifyAccessToken(tokens.accessToken);
      if (verified.success) {
        return normalizeAuthUser(verified.payload);
      }
    }
  }

  return null;
};

export interface ISignInPayload {
  email: string;
  password: string;
}

export const signInAction = async (
  payload: ISignInPayload
): Promise<IApiResponse<{ user: IAuthUser }>> => {
  const res = await serverFetch.post("/auth/login", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const parsed = await parseApiResponse<{ user?: IAuthUser }>(res);
  if (!parsed.success) {
    return { success: false, message: parsed.message };
  }

  const tokens = await extractAuthTokens(res);
  if (!tokens) {
    return {
      success: false,
      message: "Authentication succeeded but no session tokens were returned.",
    };
  }

  await setAuthTokens(tokens);

  const verified = await verifyAccessToken(tokens.accessToken);
  const user = verified.success
    ? normalizeAuthUser(verified.payload)
    : parsed.data?.user ?? null;

  if (!user) {
    return {
      success: false,
      message: "Unable to resolve user profile from session token.",
    };
  }

  try {
    const permRes = await serverFetch.get("/permissions/me", {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    const permParsed = await parseApiResponse<{
      effectivePermissions?: string[];
    }>(permRes);
    if (
      permParsed.success &&
      Array.isArray(permParsed.data?.effectivePermissions)
    ) {
      user.permissions = permParsed.data.effectivePermissions;
    }
  } catch {
    // Non-blocking: layouts still hydrate permissions via getMyPermissions()
  }

  return {
    success: true,
    message: parsed.message || "Signed in successfully",
    data: { user },
  };
};

export interface ISignUpPayload {
  name: string;
  email: string;
  password: string;
}

export const signUpAction = async (
  payload: ISignUpPayload
): Promise<IApiResponse<{ user?: IAuthUser }>> => {
  if (!siteConfig.features.allowPublicSignup) {
    return {
      success: false,
      message: "Public registration is disabled for this workspace.",
    };
  }

  const res = await serverFetch.post("/auth/register", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const parsed = await parseApiResponse<{ user?: IAuthUser }>(res);
  if (!parsed.success) {
    return { success: false, message: parsed.message };
  }

  const tokens = await extractAuthTokens(res);
  if (tokens) {
    await setAuthTokens(tokens);
  }

  return parsed;
};

export interface IChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export const changePasswordAction = async (
  payload: IChangePasswordPayload
): Promise<IApiResponse> => {
  const res = await serverFetch.post("/auth/change-password", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const parsed = await parseApiResponse(res);
  if (!parsed.success) return parsed;

  // If the backend re-issues tokens (clearing `mustChangePassword`), persist them.
  const tokens = await extractAuthTokens(res);
  if (tokens) {
    await setAuthTokens(tokens);
  }

  return parsed;
};

export const forgotPasswordAction = async (
  email: string
): Promise<IApiResponse> => {
  const res = await serverFetch.post("/auth/forgot-password", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return parseApiResponse(res);
};

export interface IResetPasswordPayload {
  token: string;
  newPassword: string;
}

export const resetPasswordAction = async (
  payload: IResetPasswordPayload
): Promise<IApiResponse> => {
  const res = await serverFetch.post("/auth/reset-password", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse(res);
};

export interface IAcceptInvitePayload {
  token: string;
  name: string;
  password: string;
}

export const acceptInviteAction = async (
  payload: IAcceptInvitePayload
): Promise<IApiResponse<{ user?: IAuthUser; redirectTo: string }>> => {
  const res = await serverFetch.post("/auth/accept-invite", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const parsed = await parseApiResponse<{ user?: IAuthUser }>(res);
  if (!parsed.success) {
    return { success: false, message: parsed.message };
  }

  const tokens = await extractAuthTokens(res);
  if (!tokens) {
    return {
      success: true,
      message: parsed.message || "Invitation accepted successfully.",
      data: { redirectTo: "/login" },
    };
  }

  await setAuthTokens(tokens);

  const verified = await verifyAccessToken(tokens.accessToken);
  const user = verified.success
    ? normalizeAuthUser(verified.payload)
    : parsed.data?.user ?? null;

  if (!user) {
    return {
      success: true,
      message: parsed.message || "Invitation accepted successfully.",
      data: { redirectTo: "/login" },
    };
  }

  try {
    const permRes = await serverFetch.get("/permissions/me", {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    const permParsed = await parseApiResponse<{
      effectivePermissions?: string[];
    }>(permRes);
    if (
      permParsed.success &&
      Array.isArray(permParsed.data?.effectivePermissions)
    ) {
      user.permissions = permParsed.data.effectivePermissions;
    }
  } catch {
    // Non-blocking: layouts hydrate permissions via getMyPermissions()
  }

  return {
    success: true,
    message: parsed.message || "Invitation accepted successfully.",
    data: {
      user,
      redirectTo: getDefaultDashboard(user.role, user),
    },
  };
};

export const logoutAction = async (): Promise<never> => {
  try {
    await serverFetch.post("/auth/logout");
  } catch {
    // Best-effort backend logout; always clear local cookies.
  }
  await clearAuthTokens();
  redirect(SIGNIN_ROUTE);
};

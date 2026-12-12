import jwt from "jsonwebtoken";
import type { IJwtPayload } from "../types/user";

/**
 * Verify a backend-issued access token.
 * Runs in the Node.js runtime (proxy.ts defaults to Node.js in Next.js 16+).
 *
 * Not a `"use server"` module on purpose — it must not be exposed as a
 * publicly callable Server Action.
 */
export type VerifyTokenResult =
  | { success: true; message: string; payload: IJwtPayload }
  | { success: false; message: string; expired?: boolean };

export const verifyAccessToken = async (token: string): Promise<VerifyTokenResult> => {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    console.error("JWT_ACCESS_SECRET is not set — all sessions will be treated as invalid.");
    return { success: false, message: "JWT secret is not configured" };
  }

  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === "string") {
      return { success: false, message: "Invalid token payload" };
    }
    return {
      success: true,
      message: "Token is valid",
      payload: decoded as IJwtPayload,
    };
  } catch (error: unknown) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Invalid token",
      expired: error instanceof jwt.TokenExpiredError,
    };
  }
};

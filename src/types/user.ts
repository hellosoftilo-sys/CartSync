/**
 * Core User Roles
 * (প্রয়োজনে ক্লায়েন্ট প্রজেক্টের জন্য এখানে নতুন রোল যোগ করতে পারবেন)
 */
export enum IUserRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  ADMIN = "ADMIN",
  USER = "USER",
}

/**
 * User Account Status
 */
export enum IUserStatus {
  ACTIVE = "ACTIVE",
  PENDING = "PENDING",
  INACTIVE = "INACTIVE",
  BLOCKED = "BLOCKED",
}

/**
 * Core User Interface
 */
export interface IUser {
  id: string;
  name: string;
  email: string;
  role: IUserRole;
  status: IUserStatus;
  avatar?: string;
  phone?: string;
  isEmailVerified?: boolean;
  /**
   * `true` when the account was created by an admin (invite flow) or the
   * password was reset, and the user must set a new password before using
   * any dashboard. Enforced only when
   * `siteConfig.features.requirePasswordChangeOnFirstLogin` is enabled.
   */
  mustChangePassword?: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Auth Session / Token Payload Interface
 * (Normalized shape used across the frontend after decoding the access token)
 */
export interface IAuthUser {
  id: string;
  name: string;
  email: string;
  role: IUserRole;
  avatar?: string;
  branchId?: string | null;
  mustChangePassword?: boolean;
  permissions?: string[];
}

/**
 * Raw JWT payload as issued by the backend.
 * Backends differ on the id claim (`id` / `userId` / `sub`), so all are optional
 * and normalized into `IAuthUser` by `normalizeAuthUser()` in `lib/auth-utils.ts`.
 */
export interface IJwtPayload {
  id?: string;
  userId?: string;
  sub?: string;
  name?: string;
  email?: string;
  role?: string;
  avatar?: string;
  branchId?: string | null;
  mustChangePassword?: boolean;
  permissions?: string[];
  iat?: number;
  exp?: number;
}

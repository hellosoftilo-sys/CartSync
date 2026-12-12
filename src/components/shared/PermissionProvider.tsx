"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { getMyPermissions } from "../../services/core/rbac.service";
import { IUserRole, type IAuthUser } from "../../types/user";

export interface IPermissionContextValue {
  effectivePermissions: string[];
  isSuperAdmin: boolean;
  isLoading: boolean;
  hasPermission: (key: string) => boolean;
  refreshPermissions: () => Promise<void>;
}

const PermissionContext = createContext<IPermissionContextValue | null>(null);

export interface PermissionProviderProps {
  user: IAuthUser;
  initialPermissions?: string[];
  initialIsSuperAdmin?: boolean;
  children: React.ReactNode;
}

export function PermissionProvider({
  user,
  initialPermissions = [],
  initialIsSuperAdmin = false,
  children,
}: PermissionProviderProps) {
  const [effectivePermissions, setEffectivePermissions] =
    useState<string[]>(initialPermissions);
  const [isSuperAdminFlag, setIsSuperAdminFlag] =
    useState<boolean>(initialIsSuperAdmin);
  const [isLoading, setIsLoading] = useState(false);

  const isSuperAdmin =
    user.role === IUserRole.SUPER_ADMIN || isSuperAdminFlag;

  const refreshPermissions = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await getMyPermissions();
      if (res.success && res.data) {
        setEffectivePermissions(res.data.effectivePermissions ?? []);
        if (typeof res.data.isSuperAdmin === "boolean") {
          setIsSuperAdminFlag(res.data.isSuperAdmin);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  const hasPermission = useCallback(
    (key: string): boolean => {
      if (isSuperAdmin) return true;
      if (effectivePermissions.includes("*") || user.permissions?.includes("*")) {
        return true;
      }
      return (
        effectivePermissions.includes(key) ||
        Boolean(user.permissions?.includes(key))
      );
    },
    [isSuperAdmin, effectivePermissions, user.permissions]
  );

  const value = useMemo<IPermissionContextValue>(
    () => ({
      effectivePermissions,
      isSuperAdmin,
      isLoading,
      hasPermission,
      refreshPermissions,
    }),
    [
      effectivePermissions,
      isSuperAdmin,
      isLoading,
      hasPermission,
      refreshPermissions,
    ]
  );

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
}

export function usePermission(): IPermissionContextValue {
  const context = useContext(PermissionContext);
  if (!context) {
    throw new Error("usePermission must be used within a PermissionProvider");
  }
  return context;
}

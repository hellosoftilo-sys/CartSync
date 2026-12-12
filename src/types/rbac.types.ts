export interface IPermission {
  id: string;
  key: string;
  module: string;
  label: string;
  description?: string | null;
}

export interface ICustomRole {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  isSystem: boolean;
  permissions?: { permission: IPermission }[];
  _count?: { users: number };
}

export type PermissionOverrideEffect = "ALLOW" | "DENY";

export interface IPermissionOverride {
  permissionId: string;
  effect: PermissionOverrideEffect;
  permission?: IPermission;
}

export interface IUserPermissionsDetail {
  customRole: ICustomRole | null;
  overrides: IPermissionOverride[];
  effectivePermissions: string[];
}

export interface IMyPermissions {
  effectivePermissions: string[];
  isSuperAdmin?: boolean;
}

export interface ICreateRolePayload {
  name: string;
  description?: string;
}

export interface IUpdateRolePayload {
  name?: string;
  description?: string;
}

export interface IPermissionOverrideInput {
  permissionId: string;
  effect: PermissionOverrideEffect;
}

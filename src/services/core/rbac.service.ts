"use server";

import { serverFetch } from "../../lib/serverFetch";
import type {
  ICreateRolePayload,
  ICustomRole,
  IMyPermissions,
  IPermission,
  IPermissionOverrideInput,
  IUpdateRolePayload,
  IUserPermissionsDetail,
} from "../../types/rbac.types";
import { parseApiResponse, type IApiResponse } from "./api.types";

export const getMyPermissions = async (): Promise<
  IApiResponse<IMyPermissions>
> => {
  const res = await serverFetch.get("/permissions/me");
  return parseApiResponse<IMyPermissions>(res);
};

export const getAllPermissions = async (): Promise<
  IApiResponse<IPermission[]>
> => {
  const res = await serverFetch.get("/permissions");
  return parseApiResponse<IPermission[]>(res);
};

export const getRoles = async (): Promise<IApiResponse<ICustomRole[]>> => {
  const res = await serverFetch.get("/roles");
  return parseApiResponse<ICustomRole[]>(res);
};

export const createRole = async (
  payload: ICreateRolePayload
): Promise<IApiResponse<ICustomRole>> => {
  const res = await serverFetch.post("/roles", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<ICustomRole>(res);
};

export const updateRole = async (
  id: string,
  payload: IUpdateRolePayload
): Promise<IApiResponse<ICustomRole>> => {
  const res = await serverFetch.patch(`/roles/${encodeURIComponent(id)}`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<ICustomRole>(res);
};

export const setRolePermissions = async (
  id: string,
  permissionIds: string[]
): Promise<IApiResponse<ICustomRole>> => {
  const res = await serverFetch.put(
    `/roles/${encodeURIComponent(id)}/permissions`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ permissionIds }),
    }
  );
  return parseApiResponse<ICustomRole>(res);
};

export const deleteRole = async (id: string): Promise<IApiResponse<null>> => {
  const res = await serverFetch.delete(`/roles/${encodeURIComponent(id)}`);
  return parseApiResponse<null>(res);
};

export const getUserPermissions = async (
  userId: string
): Promise<IApiResponse<IUserPermissionsDetail>> => {
  const res = await serverFetch.get(
    `/permissions/users/${encodeURIComponent(userId)}`
  );
  return parseApiResponse<IUserPermissionsDetail>(res);
};

export const assignUserCustomRole = async (
  userId: string,
  customRoleId: string | null
): Promise<IApiResponse<IUserPermissionsDetail>> => {
  const res = await serverFetch.put(
    `/permissions/users/${encodeURIComponent(userId)}/role`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customRoleId }),
    }
  );
  return parseApiResponse<IUserPermissionsDetail>(res);
};

export const setUserOverrides = async (
  userId: string,
  overrides: IPermissionOverrideInput[]
): Promise<IApiResponse<IUserPermissionsDetail>> => {
  const res = await serverFetch.put(
    `/permissions/users/${encodeURIComponent(userId)}/overrides`,
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ overrides }),
    }
  );
  return parseApiResponse<IUserPermissionsDetail>(res);
};

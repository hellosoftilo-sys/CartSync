"use server";

import { queryStringFormatter } from "../../lib/formatters";
import { serverFetch } from "../../lib/serverFetch";
import type { IUser, IUserRole, IUserStatus } from "../../types/user";
import { parseApiResponse, type IApiResponse } from "./api.types";

export interface IUpdateProfilePayload {
  name: string;
  phone?: string;
  avatar?: string;
}

export const getMyProfile = async (): Promise<IApiResponse<IUser>> => {
  const res = await serverFetch.get("/users/me");
  return parseApiResponse<IUser>(res);
};

export const updateMyProfile = async (
  payload: IUpdateProfilePayload
): Promise<IApiResponse<IUser>> => {
  const res = await serverFetch.patch("/users/me", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<IUser>(res);
};

export interface IGetUsersParams {
  page?: number;
  limit?: number;
  searchTerm?: string;
  role?: IUserRole | "";
  status?: IUserStatus | "";
}

export const getUsersList = async (
  params: IGetUsersParams = {}
): Promise<IApiResponse<IUser[]>> => {
  const qs = queryStringFormatter({
    page: params.page !== undefined ? String(params.page) : undefined,
    limit: params.limit !== undefined ? String(params.limit) : undefined,
    searchTerm: params.searchTerm || undefined,
    role: params.role || undefined,
    status: params.status || undefined,
  });

  const endpoint = qs ? `/users?${qs}` : "/users";
  const res = await serverFetch.get(endpoint);
  return parseApiResponse<IUser[]>(res);
};

export interface IInviteUserPayload {
  name: string;
  email: string;
  role: IUserRole;
}

export const inviteUserAction = async (
  payload: IInviteUserPayload
): Promise<IApiResponse<IUser>> => {
  const res = await serverFetch.post("/users/invite", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<IUser>(res);
};

export const updateUserRoleAction = async (
  userId: string,
  role: IUserRole
): Promise<IApiResponse<IUser>> => {
  const res = await serverFetch.patch(`/users/${encodeURIComponent(userId)}/role`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  return parseApiResponse<IUser>(res);
};

export const updateUserStatusAction = async (
  userId: string,
  status: IUserStatus
): Promise<IApiResponse<IUser>> => {
  const res = await serverFetch.patch(`/users/${encodeURIComponent(userId)}/status`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return parseApiResponse<IUser>(res);
};

export const resendInviteAction = async (
  userId: string
): Promise<IApiResponse<IUser>> => {
  const res = await serverFetch.post(
    `/users/${encodeURIComponent(userId)}/resend-invite`
  );
  return parseApiResponse<IUser>(res);
};

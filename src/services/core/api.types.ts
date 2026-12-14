export interface IPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages?: number;
}

export interface IApiResponse<T = unknown> {
  success: boolean;
  message: string;
  statusCode?: number;
  data?: T;
  meta?: IPaginationMeta;
}

export const parseApiResponse = async <T = unknown>(
  response: Response
): Promise<IApiResponse<T>> => {
  try {
    const json = (await response.json()) as Partial<IApiResponse<T>> & {
      error?: string;
    };
    return {
      success: typeof json.success === "boolean" ? json.success : response.ok,
      message:
        json.message ??
        json.error ??
        (response.ok ? "Success" : `Request failed (${response.status})`),
      statusCode: response.status,
      data: json.data,
      meta: json.meta,
    };
  } catch {
    return {
      success: response.ok,
      message: response.ok
        ? "Success"
        : `Request failed with status ${response.status}`,
      statusCode: response.status,
    };
  }
};

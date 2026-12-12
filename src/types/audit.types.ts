export interface IAuditActor {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface IAuditLog {
  id: string;
  actorId?: string | null;
  actorEmail?: string | null;
  actor?: IAuditActor | null;
  action: string;
  entity: string;
  entityId?: string | null;
  method: string;
  path: string;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  statusCode: number;
  createdAt: string;
}

export interface IGetAuditLogsParams {
  page?: number;
  limit?: number;
  searchTerm?: string;
  action?: string;
  entity?: string;
  method?: string;
}

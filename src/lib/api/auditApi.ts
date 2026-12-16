import { apiGet, apiGetWithMeta } from './client'

export interface AuditLogListItem {
  id: string
  actorId: string | null
  actorUsername: string | null
  actorDisplayName: string | null
  actorRole: string | null
  action: string
  actionType: string
  entityType: string
  entityId: string | null
  entityName: string | null
  result: 'SUCCESS' | 'FAILURE' | string
  ipAddress: string | null
  userAgent: string | null
  correlationId: string | null
  createdAt: string
}

export interface AuditLogDetail extends AuditLogListItem {
  changes: Array<{
    field: string
    oldValue: unknown
    newValue: unknown
  }> | null
  meta: Record<string, unknown> | null
}

export interface AuditSummary {
  total: number
  creates: number
  updates: number
  deletes: number
  userManagement: number
  failures: number
}

export interface ListAuditParams {
  page?: number
  pageSize?: number
  q?: string
  actorId?: string
  actorUsername?: string
  actorRole?: string
  action?: string
  entityType?: string
  result?: string
  from?: string
  to?: string
  sortBy?: string
  sortDir?: 'ASC' | 'DESC'
}

function buildQuery(params: ListAuditParams): string {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    qs.set(key, String(value))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

export async function fetchAuditSummary() {
  return apiGet<AuditSummary>('/audit-logs/summary')
}

export async function listAuditLogs(params: ListAuditParams = {}) {
  return apiGetWithMeta<AuditLogListItem[]>(
    `/audit-logs${buildQuery(params)}`,
  )
}

export async function getAuditLog(id: string) {
  return apiGet<AuditLogDetail>(`/audit-logs/${id}`)
}

import {
  hasPermission,
  normalizeRole,
  type AppRole,
  Permission,
} from '@/lib/auth/permissions'

export type JobTitle = AppRole | string

export interface AuthUser {
  id: string
  username: string
  email?: string
  fullName: string
  /** Backend sets this to jobTitle */
  role: JobTitle
  jobTitle?: JobTitle | null
  lastLoginAt?: string | null
  isActive?: boolean
  mustChangePassword?: boolean
  permissions?: string[]
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
  token?: string
  user: AuthUser
}

export interface ApiSuccess<T> {
  success: true
  data: T
  meta?: Record<string, unknown>
}

export interface ApiErrorBody {
  success: false
  error: {
    code: string
    message: string
    details?: Array<{ field?: string; message: string }>
  }
}

export class ApiError extends Error {
  code: string
  status: number

  constructor(status: number, body: ApiErrorBody['error'] | string) {
    const message = typeof body === 'string' ? body : body.message
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = typeof body === 'string' ? 'UNKNOWN' : body.code
  }
}

export function resolveUserRole(
  user: AuthUser | null | undefined,
): AppRole | null {
  if (!user) return null
  // Prefer jobTitle (backend source of truth), then role for compatibility.
  return (
    normalizeRole(user.jobTitle) ??
    normalizeRole(user.role) ??
    null
  )
}

/** Any authorized application user (admin, assistant, minister). */
export function isAppUser(user: AuthUser | null | undefined): boolean {
  return resolveUserRole(user) !== null
}

export function userCan(
  user: AuthUser | null | undefined,
  permission: Permission,
): boolean {
  if (!user) return false
  return hasPermission(
    resolveUserRole(user),
    permission,
    user.permissions ?? null,
  )
}

/** Operational staff who can manage mosques (assistant or admin). */
export function isStaffUser(user: AuthUser | null | undefined): boolean {
  return userCan(user, Permission.MOSQUES_MANAGE)
}

/** @deprecated use isStaffUser — kept for older imports */
export function isAssistantUser(user: AuthUser | null | undefined): boolean {
  return isStaffUser(user)
}

export type { AppRole }
export { Permission }

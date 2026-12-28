/** Mirrors mosques_backend centralized permissions. */

export type AppRole = 'admin' | 'assistant' | 'dronetech_staff' | 'minister'

export const APP_ROLES: AppRole[] = [
  'admin',
  'assistant',
  'dronetech_staff',
  'minister',
]

export const Permission = {
  DASHBOARD_VIEW: 'dashboard:view',
  REPORTS_VIEW: 'reports:view',
  MOSQUES_READ: 'mosques:read',
  MOSQUES_MANAGE: 'mosques:manage',
  VIDEOS_READ: 'videos:read',
  VIDEOS_MANAGE: 'videos:manage',
  USERS_MANAGE: 'users:manage',
  AUDIT_VIEW: 'audit:view',
} as const

export type Permission = (typeof Permission)[keyof typeof Permission]

const ALL_PERMISSIONS = Object.values(Permission)

export const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  minister: [
    Permission.DASHBOARD_VIEW,
    Permission.REPORTS_VIEW,
    Permission.MOSQUES_READ,
    Permission.VIDEOS_READ,
  ],
  assistant: [
    Permission.DASHBOARD_VIEW,
    Permission.REPORTS_VIEW,
    Permission.MOSQUES_READ,
    Permission.MOSQUES_MANAGE,
    Permission.VIDEOS_READ,
    Permission.VIDEOS_MANAGE,
  ],
  dronetech_staff: [
    Permission.MOSQUES_READ,
    Permission.MOSQUES_MANAGE,
    Permission.VIDEOS_READ,
    Permission.VIDEOS_MANAGE,
  ],
  admin: [...ALL_PERMISSIONS],
}

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'مسؤول النظام',
  assistant: 'مساعد',
  dronetech_staff: 'فريق درون تك',
  minister: 'الوزير',
}

export function normalizeRole(
  role: string | null | undefined,
): AppRole | null {
  if (!role) return null
  const value = role.toLowerCase()
  if ((APP_ROLES as string[]).includes(value)) {
    return value as AppRole
  }
  // Backward-compatible alias for ministry naming
  if (value === 'ministry') return 'minister'
  return null
}

export function permissionsForRole(
  role: string | null | undefined,
): readonly Permission[] {
  const normalized = normalizeRole(role)
  if (!normalized) return []
  return ROLE_PERMISSIONS[normalized]
}

export function hasPermission(
  role: string | null | undefined,
  permission: Permission,
  explicit?: readonly string[] | null,
): boolean {
  if (explicit?.length) {
    return explicit.includes(permission)
  }
  return permissionsForRole(role).includes(permission)
}

export function hasAnyPermission(
  role: string | null | undefined,
  permissions: Permission[],
  explicit?: readonly string[] | null,
): boolean {
  return permissions.some((p) => hasPermission(role, p, explicit))
}

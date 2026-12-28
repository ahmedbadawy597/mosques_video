import { describe, expect, it } from 'vitest'
import {
  hasPermission,
  normalizeRole,
  Permission,
  ROLE_PERMISSIONS,
} from './permissions'

describe('permissions', () => {
  it('normalizes ministry aliases to minister', () => {
    expect(normalizeRole('ministry')).toBe('minister')
    expect(normalizeRole('MINISTER')).toBe('minister')
  })

  it('keeps minister away from admin modules', () => {
    expect(hasPermission('minister', Permission.USERS_MANAGE)).toBe(false)
    expect(hasPermission('minister', Permission.AUDIT_VIEW)).toBe(false)
    expect(hasPermission('minister', Permission.MOSQUES_MANAGE)).toBe(false)
    expect(ROLE_PERMISSIONS.minister).toContain(Permission.DASHBOARD_VIEW)
    expect(ROLE_PERMISSIONS.minister).toContain(Permission.REPORTS_VIEW)
  })

  it('gives dronetech_staff full mosque management only', () => {
    expect(normalizeRole('dronetech_staff')).toBe('dronetech_staff')
    const allowed: string[] = [
      Permission.MOSQUES_READ,
      Permission.MOSQUES_MANAGE,
      Permission.VIDEOS_READ,
      Permission.VIDEOS_MANAGE,
    ]
    for (const permission of Object.values(Permission)) {
      expect(hasPermission('dronetech_staff', permission)).toBe(
        allowed.includes(permission),
      )
    }
  })

  it('honors explicit permission lists from /auth/me', () => {
    expect(
      hasPermission('minister', Permission.USERS_MANAGE, [
        Permission.USERS_MANAGE,
      ]),
    ).toBe(true)
  })
})

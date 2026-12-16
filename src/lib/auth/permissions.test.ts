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

  it('honors explicit permission lists from /auth/me', () => {
    expect(
      hasPermission('minister', Permission.USERS_MANAGE, [
        Permission.USERS_MANAGE,
      ]),
    ).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { Permission } from '@/lib/auth/permissions'
import {
  isAppUser,
  isAssistantUser,
  isStaffUser,
  resolveUserRole,
  userCan,
  type AuthUser,
} from './types'

function user(partial: Partial<AuthUser>): AuthUser {
  return {
    id: '1',
    username: 'u',
    fullName: 'User',
    role: 'minister',
    ...partial,
  }
}

describe('RBAC helpers', () => {
  it('accepts minister as app user but not staff', () => {
    expect(isAppUser(user({ role: 'minister' }))).toBe(true)
    expect(isStaffUser(user({ role: 'minister' }))).toBe(false)
    expect(userCan(user({ role: 'minister' }), Permission.REPORTS_VIEW)).toBe(
      true,
    )
    expect(userCan(user({ role: 'minister' }), Permission.MOSQUES_MANAGE)).toBe(
      false,
    )
  })

  it('accepts assistant and admin for mosque management', () => {
    expect(isStaffUser(user({ role: 'assistant' }))).toBe(true)
    expect(isStaffUser(user({ role: 'admin' }))).toBe(true)
    expect(isAssistantUser(user({ role: 'assistant' }))).toBe(true)
    expect(
      userCan(user({ role: 'assistant' }), Permission.USERS_MANAGE),
    ).toBe(false)
    expect(userCan(user({ role: 'admin' }), Permission.AUDIT_VIEW)).toBe(true)
  })

  it('resolves role from jobTitle when needed', () => {
    expect(
      resolveUserRole(user({ role: 'staff_member', jobTitle: 'assistant' })),
    ).toBe('assistant')
  })

  it('rejects unknown roles', () => {
    expect(isAppUser(user({ role: 'guest' }))).toBe(false)
    expect(isAppUser(null)).toBe(false)
  })
})

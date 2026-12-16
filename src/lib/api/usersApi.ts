import { apiGet, apiGetWithMeta, apiPatch, apiPost } from './client'
import type { AppRole } from '@/lib/auth/permissions'

export interface ManagedUser {
  id: string
  username: string
  email: string
  fullName: string
  jobTitle: AppRole | string
  role: AppRole | string
  isActive: boolean
  mustChangePassword: boolean
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
  isProtected?: boolean
}

export interface UsersListMeta {
  total: number
  page: number
  pageSize: number
}

export interface ListUsersParams {
  page?: number
  pageSize?: number
  q?: string
  jobTitle?: string
  isActive?: boolean
}

export interface CreateUserPayload {
  username: string
  email: string
  password: string
  fullName: string
  jobTitle: AppRole
  mustChangePassword?: boolean
}

export interface UpdateUserPayload {
  email?: string
  fullName?: string
  jobTitle?: AppRole
  isActive?: boolean
  mustChangePassword?: boolean
}

function buildQuery(params: ListUsersParams): string {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', String(params.page))
  if (params.pageSize) qs.set('pageSize', String(params.pageSize))
  if (params.q?.trim()) qs.set('q', params.q.trim())
  if (params.jobTitle) qs.set('jobTitle', params.jobTitle)
  if (params.isActive === true || params.isActive === false) {
    qs.set('isActive', String(params.isActive))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

export async function listUsers(params: ListUsersParams = {}) {
  return apiGetWithMeta<ManagedUser[]>(`/users${buildQuery(params)}`)
}

export async function getUser(id: string) {
  return apiGet<ManagedUser>(`/users/${id}`)
}

export async function createUser(payload: CreateUserPayload) {
  return apiPost<ManagedUser>('/users', payload)
}

export async function updateUser(id: string, payload: UpdateUserPayload) {
  return apiPatch<ManagedUser>(`/users/${id}`, payload)
}

export async function deactivateUser(id: string) {
  return apiPost<ManagedUser>(`/users/${id}/deactivate`, {})
}

export async function resetUserPassword(
  id: string,
  newPassword: string,
  mustChangePassword = true,
) {
  return apiPost<ManagedUser>(`/users/${id}/reset-password`, {
    newPassword,
    mustChangePassword,
  })
}

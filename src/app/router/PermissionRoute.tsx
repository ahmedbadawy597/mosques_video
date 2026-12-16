import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/app/providers/AuthProvider'
import { LoadingState } from '@/components/common/LoadingState'
import type { Permission } from '@/lib/auth/permissions'

interface PermissionRouteProps {
  children: ReactNode
  permission: Permission
  /** Where to send unauthorized authenticated users. */
  fallbackTo?: string
}

/** Blocks direct URL access when the user lacks the required permission. */
export function PermissionRoute({
  children,
  permission,
  fallbackTo = '/',
}: PermissionRouteProps) {
  const { loading, isAuthenticated, can } = useAuth()

  if (loading) {
    return <LoadingState message="جاري التحقق من الصلاحيات..." />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (!can(permission)) {
    return <Navigate to={fallbackTo} replace />
  }

  return children
}

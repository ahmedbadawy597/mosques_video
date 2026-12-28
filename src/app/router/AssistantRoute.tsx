import type { ReactNode } from 'react'
import { Permission } from '@/lib/auth/permissions'
import { PermissionRoute } from './PermissionRoute'

interface AssistantRouteProps {
  children: ReactNode
}

/** Protects إدارة المساجد — requires mosques:manage. */
export function AssistantRoute({ children }: AssistantRouteProps) {
  return (
    <PermissionRoute permission={Permission.MOSQUES_MANAGE}>
      {children}
    </PermissionRoute>
  )
}

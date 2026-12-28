import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, useRoutes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { LoadingState } from '@/components/common/LoadingState'
import { Permission } from '@/lib/auth/permissions'
import { AssistantRoute } from './AssistantRoute'
import { PermissionRoute } from './PermissionRoute'
import { ProtectedRoute } from './ProtectedRoute'

const HomePage = lazy(() =>
  import('@/pages/HomePage').then((m) => ({ default: m.HomePage })),
)
const ManageMosquesPage = lazy(() =>
  import('@/pages/ManageMosquesPage').then((m) => ({
    default: m.ManageMosquesPage,
  })),
)
const MosqueLandingPage = lazy(() =>
  import('@/pages/MosqueLandingPage').then((m) => ({
    default: m.MosqueLandingPage,
  })),
)
const ReportsPage = lazy(() =>
  import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
)
const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const AdminUsersPage = lazy(() =>
  import('@/pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
)
const AuditLogsPage = lazy(() =>
  import('@/pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })),
)

function SuspensePage({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingState message="جاري تجهيز الصفحة..." />}>
      {children}
    </Suspense>
  )
}

export function AppRouter() {
  return useRoutes([
    {
      path: '/login',
      element: (
        <SuspensePage>
          <LoginPage />
        </SuspensePage>
      ),
    },
    {
      path: '/',
      element: (
        <ProtectedRoute>
          <AppShell />
        </ProtectedRoute>
      ),
      children: [
        {
          index: true,
          element: (
            <PermissionRoute permission={Permission.DASHBOARD_VIEW}>
              <SuspensePage>
                <HomePage />
              </SuspensePage>
            </PermissionRoute>
          ),
        },
        {
          path: 'add',
          element: <Navigate to="/manage" replace />,
        },
        {
          path: 'manage',
          element: (
            <AssistantRoute>
              <SuspensePage>
                <ManageMosquesPage />
              </SuspensePage>
            </AssistantRoute>
          ),
        },
        {
          path: 'manage/mosques/:objectId',
          element: (
            <AssistantRoute>
              <SuspensePage>
                <MosqueLandingPage />
              </SuspensePage>
            </AssistantRoute>
          ),
        },
        {
          path: 'reports',
          element: (
            <PermissionRoute permission={Permission.REPORTS_VIEW}>
              <SuspensePage>
                <ReportsPage />
              </SuspensePage>
            </PermissionRoute>
          ),
        },
        {
          path: 'admin/users',
          element: (
            <PermissionRoute permission={Permission.USERS_MANAGE}>
              <SuspensePage>
                <AdminUsersPage />
              </SuspensePage>
            </PermissionRoute>
          ),
        },
        {
          path: 'admin/audit-logs',
          element: (
            <PermissionRoute permission={Permission.AUDIT_VIEW}>
              <SuspensePage>
                <AuditLogsPage />
              </SuspensePage>
            </PermissionRoute>
          ),
        },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    },
  ])
}

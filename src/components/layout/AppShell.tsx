import { useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { APP_CONFIG } from '@/config/app'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import type { PageMeta, ShellOutletContext } from './page-meta'
import './sidebar.css'
import './topbar.css'

const TITLES: Record<string, PageMeta> = {
  '/': {
    title: 'الرئيسية',
    subtitle: 'مؤشرات وفيديوهات التصوير الجوي',
  },
  '/manage': {
    title: 'إدارة المساجد',
    subtitle: 'بحث، ربط فيديو، وتعديل بيانات الطبقة',
  },
  '/reports': {
    title: 'التقارير',
    subtitle: 'استعلامات، معاينة، وتصدير CSV',
  },
  '/admin/users': {
    title: 'إدارة المستخدمين',
    subtitle: 'إنشاء الحسابات وتعديل الأدوار والحالة',
  },
  '/admin/audit-logs': {
    title: 'سجلات التدقيق',
    subtitle: 'تتبع الأنشطة والتغييرات على مستوى النظام',
  },
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(APP_CONFIG.sidebarCollapsedKey) === '1'
  } catch {
    return false
  }
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [pageOverride, setPageOverride] = useState<PageMeta | null>(null)
  const location = useLocation()

  const setPageMeta = useCallback((meta: PageMeta | null) => {
    setPageOverride(meta)
  }, [])

  const routeMeta = useMemo((): PageMeta => {
    if (location.pathname.startsWith('/manage/mosques/')) {
      return {
        title: 'صفحة المسجد',
        subtitle: 'عرض الفيديو والموقع وبيانات الطبقة',
      }
    }
    return (
      TITLES[location.pathname] ?? {
        title: APP_FALLBACK_TITLE,
        subtitle: 'المنصة الرقمية للتصوير الجوي والرفع المساحي',
      }
    )
  }, [location.pathname])

  const pageMeta = pageOverride ?? routeMeta

  useEffect(() => {
    setMobileOpen(false)
    setPageOverride(null)
  }, [location.pathname])

  useEffect(() => {
    document.body.classList.toggle('is-drawer-open', mobileOpen)
    return () => document.body.classList.remove('is-drawer-open')
  }, [mobileOpen])

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(APP_CONFIG.sidebarCollapsedKey, next ? '1' : '0')
      } catch {
        /* ignore */
      }
      return next
    })
  }

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-is-collapsed' : ''}`}>
      <Sidebar
        open={mobileOpen}
        collapsed={collapsed}
        onClose={() => setMobileOpen(false)}
        onToggleCollapsed={toggleCollapsed}
      />
      <div className="main-area">
        <TopBar
          title={pageMeta.title}
          subtitle={pageMeta.subtitle}
          onOpenSidebar={() => setMobileOpen(true)}
        />
        <div className="main-scroll">
          <Outlet context={{ setPageMeta } satisfies ShellOutletContext} />
        </div>
      </div>
    </div>
  )
}

const APP_FALLBACK_TITLE = 'المنصة الرقمية للتصوير الجوى والرفع المساحى'

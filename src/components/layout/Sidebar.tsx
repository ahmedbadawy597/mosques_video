import { NavLink, useNavigate } from 'react-router-dom'
import { APP_CONFIG } from '@/config/app'
import { useAuth } from '@/app/providers/AuthProvider'
import { useTheme } from '@/app/providers/ThemeProvider'
import './sidebar.css'

const APP_NAV = [
  {
    to: '/manage',
    label: 'إدارة المساجد',
    hint: 'بحث · رفع فيديو · تعديل',
    icon: 'fa-mosque',
    end: false,
    section: 'العمل اليومي',
  },
  {
    to: '/',
    label: 'الرئيسية',
    hint: 'المؤشرات والفيديوهات',
    icon: 'fa-chart-pie',
    end: true,
    section: 'المتابعة',
  },
  {
    to: '/reports',
    label: 'التقارير',
    hint: 'استعلامات وتصدير',
    icon: 'fa-file-lines',
    end: false,
    section: 'المتابعة',
  },
] as const

interface SidebarProps {
  open: boolean
  collapsed: boolean
  onClose: () => void
  onToggleCollapsed: () => void
}

export function Sidebar({
  open,
  collapsed,
  onClose,
  onToggleCollapsed,
}: SidebarProps) {
  const { isDark, setTheme } = useTheme()
  const { user, logout, loading, isAuthenticated } = useAuth()
  const navigate = useNavigate()

  return (
    <>
      <div
        className={`sidebar-backdrop ${open ? 'is-open' : ''}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside
        className={`sidebar ${open ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`}
        aria-label="القائمة الجانبية"
        data-collapsed={collapsed ? 'true' : 'false'}
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <div className="sidebar-logo-wrap" title={APP_CONFIG.orgName}>
              <img
                src={APP_CONFIG.logoUrl}
                alt=""
                width={40}
                height={40}
                className="sidebar-logo"
                decoding="async"
              />
            </div>
            <div className="sidebar-brand-copy">
              <p className="sidebar-org">{APP_CONFIG.orgName}</p>
              <h1 className="sidebar-title">منصة فيديوهات المساجد</h1>
            </div>
            <button
              type="button"
              className="sidebar-collapse-btn no-print"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
              title={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            >
              <i
                className={`fa-solid ${collapsed ? 'fa-indent' : 'fa-outdent'}`}
                aria-hidden
              />
            </button>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="التنقل الرئيسي">
          {APP_NAV.map((item, index) => {
            const prevSection = index > 0 ? APP_NAV[index - 1].section : null
            const showSection = item.section !== prevSection
            return (
              <div key={item.to} className="sidebar-nav-block">
                {showSection ? (
                  <p className="sidebar-section-label">{item.section}</p>
                ) : null}
                <NavLink
                  to={item.to}
                  end={item.end}
                  title={item.label}
                  aria-label={item.label}
                  className={({ isActive }) =>
                    `sidebar-link ${isActive ? 'is-active' : ''}`
                  }
                  onClick={onClose}
                >
                  <span className="sidebar-link-icon" aria-hidden>
                    <i className={`fa-solid ${item.icon}`} />
                  </span>
                  <span className="sidebar-link-text">
                    <span className="sidebar-link-label">{item.label}</span>
                    <span className="sidebar-link-hint">{item.hint}</span>
                  </span>
                </NavLink>
              </div>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="theme-control" role="group" aria-label="المظهر">
            <button
              type="button"
              className={`theme-icon-btn ${!isDark ? 'is-active' : ''}`}
              aria-pressed={!isDark}
              title="المظهر النهاري"
              onClick={() => setTheme('light')}
            >
              <i className="fa-solid fa-sun" aria-hidden />
              <span>نهاري</span>
            </button>
            <button
              type="button"
              className={`theme-icon-btn ${isDark ? 'is-active' : ''}`}
              aria-pressed={isDark}
              title="المظهر الليلي"
              onClick={() => setTheme('dark')}
            >
              <i className="fa-solid fa-moon" aria-hidden />
              <span>ليلي</span>
            </button>
          </div>

          {!loading && isAuthenticated ? (
            <div className="sidebar-auth-box">
              <div className="sidebar-auth-user" title={user?.fullName}>
                <span className="sidebar-auth-avatar" aria-hidden>
                  <i className="fa-solid fa-user-shield" />
                </span>
                <span className="sidebar-auth-meta">
                  <span className="sidebar-auth-name">
                    {user?.fullName || user?.username}
                  </span>
                  <span className="sidebar-auth-role">موظف الوزارة</span>
                </span>
              </div>
              <button
                type="button"
                className="sidebar-auth-btn"
                title="تسجيل الخروج"
                onClick={() => {
                  void logout().then(() => {
                    onClose()
                    navigate('/login', { replace: true })
                  })
                }}
              >
                <i className="fa-solid fa-right-from-bracket" aria-hidden />
                <span>خروج</span>
              </button>
            </div>
          ) : null}

          <p className="powered">{APP_CONFIG.poweredBy}</p>
        </div>
      </aside>
    </>
  )
}

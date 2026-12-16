import { APP_CONFIG } from '@/config/app'

interface TopBarProps {
  title: string
  subtitle: string
  onOpenSidebar: () => void
}

export function TopBar({ title, subtitle, onOpenSidebar }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-start">
          <button
            type="button"
            className="menu-btn menu-btn-mobile no-print"
            onClick={onOpenSidebar}
            aria-label="فتح القائمة الجانبية"
            title="فتح القائمة الجانبية"
          >
            <i className="fa-solid fa-bars" aria-hidden />
          </button>
          <div className="topbar-copy">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
        </div>
        <div className="topbar-end">
          <p className="org-chip" title={APP_CONFIG.orgName}>
            <i className="fa-solid fa-landmark" aria-hidden />
            <span>{APP_CONFIG.orgName}</span>
          </p>
        </div>
      </div>
    </header>
  )
}

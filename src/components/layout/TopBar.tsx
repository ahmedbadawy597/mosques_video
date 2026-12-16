import { useEffect, useState } from 'react'
import { APP_CONFIG } from '@/config/app'

interface TopBarProps {
  title: string
  subtitle: string
  onOpenSidebar: () => void
}

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

export function TopBar({ title, subtitle, onOpenSidebar }: TopBarProps) {
  const now = useClock()
  const time = new Intl.DateTimeFormat('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now)
  const date = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now)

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

          <div className="topbar-brand">
            <span className="brand-mark" aria-hidden>
              <img src={APP_CONFIG.logoUrl} alt="" width={32} height={32} />
            </span>
            <div className="brand-text">
              <b>{APP_CONFIG.orgName}</b>
              <small>{title}</small>
            </div>
          </div>
        </div>

        <div className="topbar-end">
          <div
            className="topbar-page-meta"
            lang="ar"
            role="group"
            aria-label={`${title}${subtitle ? ` — ${subtitle}` : ''}`}
          >
            <p className="topbar-page-title">{title}</p>
            {subtitle ? (
              <p className="topbar-page-eyebrow">{subtitle}</p>
            ) : null}
          </div>
          <div className="topbar-clock" aria-live="polite">
            <b>{time}</b>
            <span>{date}</span>
          </div>
        </div>
      </div>
    </header>
  )
}

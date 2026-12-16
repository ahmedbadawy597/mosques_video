import { useEffect, type ReactNode } from 'react'
import { APP_CONFIG } from '@/config/app'
import { Button } from '@/components/ui/Button'
import './modal.css'

interface ModalProps {
  open: boolean
  title: string
  message?: string
  onClose: () => void
  children?: ReactNode
  /** Wider panel for forms / detail views. */
  wide?: boolean
  subtitle?: string
}

export function Modal({
  open,
  title,
  message,
  onClose,
  children,
  wide = false,
  subtitle,
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="app-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-modal-title"
      onClick={onClose}
    >
      <div
        className={`app-modal ${wide ? 'is-wide' : ''} ${children ? 'has-body' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children ? (
          <>
            <header className="app-modal-header">
              <div className="app-modal-heading">
                <span className="app-modal-mark" aria-hidden>
                  <img src={APP_CONFIG.logoUrl} alt="" width={28} height={28} />
                </span>
                <div>
                  <h3 id="app-modal-title">{title}</h3>
                  {subtitle ? <p>{subtitle}</p> : null}
                </div>
              </div>
              <button
                type="button"
                className="app-modal-close"
                onClick={onClose}
                aria-label="إغلاق"
              >
                <i className="fa-solid fa-xmark" aria-hidden />
              </button>
            </header>
            <div className="app-modal-body">{children}</div>
          </>
        ) : (
          <div className="app-modal-simple">
            <img
              src={APP_CONFIG.logoUrl}
              alt=""
              width={56}
              height={56}
              className="app-modal-logo"
            />
            <h3 id="app-modal-title">{title}</h3>
            {message ? <p>{message}</p> : null}
            <Button onClick={onClose} className="app-modal-ok">
              موافق
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

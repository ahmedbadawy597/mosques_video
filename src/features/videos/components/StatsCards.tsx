import type { VideoStats } from '../types'
import './stats-cards.css'

const CARDS = [
  {
    key: 'videos',
    label: 'إجمالي الفيديوهات',
    sub: 'فيديوهات مرتبطة بالمساجد',
    icon: 'fa-video',
    tone: 'resolved' as const,
    getValue: (s: VideoStats) => String(s.totalVideos),
  },
  {
    key: 'govs',
    label: 'المحافظات المغطاة',
    sub: 'نطاق التغطية الحالي',
    icon: 'fa-map-location-dot',
    tone: 'brand' as const,
    getValue: (s: VideoStats) => String(s.uniqueGovernorates),
  },
  {
    key: 'mosques',
    label: 'المساجد الموثقة',
    sub: 'مساجد لها فيديو مسجّل',
    icon: 'fa-mosque',
    tone: 'gold' as const,
    getValue: (s: VideoStats) => String(s.uniqueMosques),
  },
]

export function StatsCards({ stats }: { stats: VideoStats }) {
  return (
    <section className="stats" aria-label="مؤشرات المنصة">
      {CARDS.map((card) => (
        <article key={card.key} className={`stat tone-${card.tone}`}>
          <span className="stat-accent" aria-hidden />
          <span className="stat-glow" aria-hidden />
          <div className="stat-top">
            <div className="stat-copy">
              <p className="stat-label">{card.label}</p>
              <p className="stat-value">{card.getValue(stats)}</p>
            </div>
            <span className="stat-icon" aria-hidden>
              <i className={`fa-solid ${card.icon}`} />
            </span>
          </div>
          <p className="stat-sub">{card.sub}</p>
        </article>
      ))}

      <article className="stat tone-study" aria-live="polite">
        <span className="stat-accent" aria-hidden />
        <span className="stat-glow" aria-hidden />
        <div className="stat-top">
          <div className="stat-copy">
            <p className="stat-label">حالة النظام</p>
            <p className="stat-value status-live">
              <span className="status-dot" aria-hidden />
              متصل
            </p>
          </div>
          <span className="stat-icon" aria-hidden>
            <i className="fa-solid fa-signal" />
          </span>
        </div>
        <p className="stat-sub">المنصة تعمل بشكل طبيعي</p>
      </article>
    </section>
  )
}

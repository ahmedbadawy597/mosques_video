import { APP_CONFIG } from '@/config/app'
import './page-banner.css'

const STAR_POSITIONS = [
  { left: '8%', top: '20%', duration: '3s', delay: '0s' },
  { left: '22%', top: '70%', duration: '4s', delay: '0.5s' },
  { left: '35%', top: '35%', duration: '5s', delay: '1s' },
  { left: '48%', top: '82%', duration: '3s', delay: '1.5s' },
  { left: '60%', top: '18%', duration: '4s', delay: '2s' },
  { left: '72%', top: '60%', duration: '5s', delay: '2.5s' },
  { left: '85%', top: '30%', duration: '3s', delay: '3s' },
  { left: '93%', top: '78%', duration: '4s', delay: '3.5s' },
] as const

interface PageBannerProps {
  greet?: string
  title?: string
  lede?: string
}

export function PageBanner({
  greet = 'وزارة الأوقاف المصرية',
  title = 'المنصة الرقمية للتصوير الجوي والرفع المساحي للمساجد',
  lede = 'مؤشرات التغطية، فيديوهات المساجد، وتقارير المتابعة في مكان واحد',
}: PageBannerProps) {
  return (
    <section className="page-banner" aria-label="بانر المنصة">
      <div className="page-banner-pat" aria-hidden />
      <div className="page-banner-sheen" aria-hidden />
      {STAR_POSITIONS.map((star, i) => (
        <i
          key={i}
          className="page-banner-star"
          aria-hidden
          style={{
            left: star.left,
            top: star.top,
            animationDuration: star.duration,
            animationDelay: star.delay,
          }}
        />
      ))}

      <div className="page-banner-inner">
        <div className="page-banner-medal">
          <img src={APP_CONFIG.logoUrl} alt="" width={132} height={132} />
        </div>
        <div className="page-banner-hello">
          <p className="page-banner-greet">{greet}</p>
          <h1>{title}</h1>
          <p className="page-banner-lede">{lede}</p>
        </div>
      </div>
    </section>
  )
}

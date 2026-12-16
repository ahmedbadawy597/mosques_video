import { useEffect, useRef, useState } from 'react'
import { VideoPlayer } from '@/components/media/VideoPlayer'
import { APP_CONFIG } from '@/config/app'
import { isSpecified } from '@/utils/isSpecified'
import { toSafeHref } from '@/utils/safeUrl'
import type { VideoRecord } from '../types'
import './video-card.css'

interface VideoCardProps {
  video: VideoRecord
}

export function VideoCard({ video }: VideoCardProps) {
  const rootRef = useRef<HTMLElement | null>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    const node = rootRef.current
    if (!node) return

    if (typeof IntersectionObserver === 'undefined') {
      setActive(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry?.isIntersecting) {
          setActive(true)
          observer.disconnect()
        }
      },
      { rootMargin: '240px 0px', threshold: 0.01 },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const mapHref = isSpecified(video.mapUrl) ? toSafeHref(video.mapUrl) : null
  const governorate = video.governorate || APP_CONFIG.unspecified
  const address = video.address?.trim()

  return (
    <article ref={rootRef} className="video-card">
      <div className="video-card-media">
        <VideoPlayer
          id={video.id}
          name={video.name}
          videoUrl={video.videoUrl}
          videoType={video.videoType}
          governorate={governorate}
          active={active}
          showGovernorate={false}
        />
      </div>

      <div className="video-card-body">
        <p className="video-card-eyebrow">{governorate}</p>
        <h3 className="video-card-title">
          {video.name || APP_CONFIG.unspecified}
        </h3>

        {address ? (
          <dl className="video-card-facts">
            <div>
              <dt>العنوان</dt>
              <dd>{address}</dd>
            </div>
          </dl>
        ) : null}

        <div className="video-card-actions" role="group" aria-label="روابط المسجد">
          {mapHref ? (
            <a
              className="video-btn video-btn-primary"
              href={mapHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              <i className="fa-solid fa-location-dot" aria-hidden />
              عرض الموقع
            </a>
          ) : (
            <span
              className="video-btn video-btn-secondary is-disabled"
              aria-disabled="true"
            >
              <i className="fa-solid fa-location-dot" aria-hidden />
              الموقع غير متاح
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

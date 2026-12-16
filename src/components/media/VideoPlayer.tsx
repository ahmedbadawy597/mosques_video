import { useEffect, useRef, useState } from 'react'
import { resolvePlayableVideoUrl } from '@/features/videos/services/mosquesApi'
import { toSafeHref } from '@/utils/safeUrl'
import type { VideoType } from '@/features/videos/types'
import './video-player.css'

interface VideoPlayerProps {
  id: string
  name: string
  videoUrl: string
  videoType: VideoType
  governorate: string
  active: boolean
  showGovernorate?: boolean
  /**
   * Hero mode: park on a sharp mid-clip frame with a loading state.
   * No autoplay, so there is no wrong-frame crossfade.
   */
  heroMode?: boolean
}

function waitForEvent(
  el: HTMLVideoElement,
  event: 'loadedmetadata' | 'seeked' | 'loadeddata' | 'error',
  timeoutMs = 8000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => {
      window.clearTimeout(timer)
      el.removeEventListener(event, onOk)
      el.removeEventListener('error', onErr)
      fn()
    }
    const onOk = () => done(() => resolve())
    const onErr = () => done(() => reject(new Error(event)))
    const timer = window.setTimeout(
      () => done(() => reject(new Error('timeout'))),
      timeoutMs,
    )
    el.addEventListener(event, onOk, { once: true })
    el.addEventListener('error', onErr, { once: true })
  })
}

export function VideoPlayer({
  name,
  videoUrl,
  videoType,
  governorate,
  active,
  showGovernorate = true,
  heroMode = false,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [playUrl, setPlayUrl] = useState<string | null>(null)
  const [resolving, setResolving] = useState(false)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const [heroReady, setHeroReady] = useState(!heroMode)

  useEffect(() => {
    if (!active || !videoUrl) {
      setPlayUrl(null)
      setHeroReady(!heroMode)
      return
    }

    let cancelled = false
    setResolving(true)
    setFailedUrl(null)
    setHeroReady(!heroMode)

    void resolvePlayableVideoUrl(videoUrl)
      .then((url) => {
        if (!cancelled) setPlayUrl(url)
      })
      .catch(() => {
        if (!cancelled) setPlayUrl(videoUrl)
      })
      .finally(() => {
        if (!cancelled) setResolving(false)
      })

    return () => {
      cancelled = true
    }
  }, [active, videoUrl, heroMode])

  useEffect(() => {
    if (!heroMode || !playUrl) return

    let cancelled = false
    let tries = 0

    const parkOnFrame = async () => {
      const el = videoRef.current
      if (!el) {
        if (tries++ < 20 && !cancelled) {
          window.setTimeout(() => {
            void parkOnFrame()
          }, 50)
        } else if (!cancelled) {
          setHeroReady(true)
        }
        return
      }

      el.muted = true
      el.pause()

      try {
        if (el.readyState < 1) {
          await waitForEvent(el, 'loadedmetadata')
        }
        if (cancelled) return

        const target = Math.min(
          1.2,
          Number.isFinite(el.duration) && el.duration > 2
            ? el.duration * 0.1
            : 1.2,
        )

        if (Math.abs(el.currentTime - target) > 0.05) {
          const seek = waitForEvent(el, 'seeked')
          el.currentTime = target
          await seek
        }

        if (cancelled) return
        el.pause()
        setHeroReady(true)
      } catch {
        if (!cancelled) setHeroReady(true)
      }
    }

    void parkOnFrame()
    return () => {
      cancelled = true
    }
  }, [playUrl, heroMode])

  const safeVideo = playUrl ? toSafeHref(playUrl) : null
  const failed = !resolving && (!safeVideo || failedUrl === playUrl)
  const showLoader = active && (resolving || (heroMode && !heroReady))

  const isEmbed =
    videoType === 'youtube' || videoType === 'vimeo' || videoType === 'iframe'

  return (
    <div
      className={`video-player${heroMode ? ' is-hero' : ''}${showLoader ? ' is-loading' : ''}`}
    >
      {showLoader ? (
        <div className="video-placeholder video-loading" aria-live="polite">
          <i className="fa-solid fa-spinner fa-spin" aria-hidden />
          <span>جاري تجهيز المشهد…</span>
        </div>
      ) : null}

      {active && safeVideo && !failed ? (
        isEmbed ? (
          <iframe
            className="video-frame"
            src={safeVideo}
            title={name}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            onError={() => setFailedUrl(playUrl)}
          />
        ) : (
          <video
            ref={videoRef}
            className={`video-el${heroMode && !heroReady ? ' is-preparing' : ''}`}
            controls
            playsInline
            preload="auto"
            onError={() => setFailedUrl(playUrl)}
          >
            <source
              src={safeVideo}
              type={videoType === 'hls' ? 'application/x-mpegURL' : 'video/mp4'}
            />
          </video>
        )
      ) : null}

      {!active || (!safeVideo && !showLoader) ? (
        <div className="video-placeholder" aria-hidden>
          <i className="fa-solid fa-play" />
        </div>
      ) : null}

      {showGovernorate ? <div className="gov-chip">{governorate}</div> : null}

      {failed ? (
        <div className="video-error">
          <i className="fa-solid fa-circle-exclamation" aria-hidden />
          <p>تعذر تشغيل الفيديو مباشرة</p>
          {safeVideo ? (
            <a
              className="btn btn-primary"
              href={safeVideo}
              target="_blank"
              rel="noopener noreferrer"
            >
              <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden />
              فتح الرابط
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

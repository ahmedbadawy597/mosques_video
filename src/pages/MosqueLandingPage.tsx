import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/common/EmptyState'
import { LoadingState } from '@/components/common/LoadingState'
import type { ShellOutletContext } from '@/components/layout/page-meta'
import { VideoPlayer } from '@/components/media/VideoPlayer'
import { getGovernorateCode } from '@/constants/governorates'
import { GovernorateSelect } from '@/components/ui/GovernorateSelect'
import { MosqueMap } from '@/features/videos/components/MosqueMap'
import {
  getMosque,
  linkMosqueVideo,
  updateMosque,
  uploadMosqueVideo,
} from '@/features/videos/services/mosquesApi'
import { useVideos } from '@/app/providers/VideosProvider'
import { deriveGovernorate } from '@/features/videos/utils/deriveGovernorate'
import { isSpecified } from '@/utils/isSpecified'
import { toSafeHref } from '@/utils/safeUrl'
import type { VideoRecord } from '@/features/videos/types'
import '@/features/videos/components/mosque-landing.css'

export function MosqueLandingPage() {
  const { objectId: objectIdParam } = useParams()
  const objectId = Number(objectIdParam)
  const navigate = useNavigate()
  const { setPageMeta } = useOutletContext<ShellOutletContext>()
  const { reload: reloadCatalog } = useVideos()

  const [mosque, setMosque] = useState<VideoRecord | null>(null)
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<{
    tone: 'success' | 'error'
    title: string
    message: string
  } | null>(null)
  const [copied, setCopied] = useState(false)
  const [videoExpanded, setVideoExpanded] = useState(false)
  const [mapExpanded, setMapExpanded] = useState(false)

  const showToast = (
    tone: 'success' | 'error',
    title: string,
    message: string,
  ) => {
    setToast({ tone, title, message })
  }

  const [name, setName] = useState('')
  const [governorate, setGovernorate] = useState('')
  const [address, setAddress] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)

  const load = async () => {
    if (!Number.isFinite(objectId) || objectId <= 0) {
      setStatus('error')
      setError('معرف المسجد غير صالح')
      return
    }
    setStatus('loading')
    setError(null)
    try {
      const data = await getMosque(objectId)
      const derived = deriveGovernorate(data.governorate, data.address)
      setMosque({
        ...data,
        governorate: derived ?? data.governorate,
      })
      setName(data.name)
      setGovernorate(derived ?? '')
      setAddress(data.address)
      setVideoUrl(data.videoUrl || '')
      setStatus('ready')
    } catch (err) {
      setStatus('error')
      setError(
        err instanceof Error ? err.message : 'تعذر تحميل بيانات المسجد',
      )
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload on route id only
  }, [objectId])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(t)
  }, [toast])

  useEffect(() => {
    const open = videoExpanded || mapExpanded
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVideoExpanded(false)
        setMapExpanded(false)
      }
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [videoExpanded, mapExpanded])

  const mapHref =
    mosque && isSpecified(mosque.mapUrl) ? toSafeHref(mosque.mapUrl) : null
  const hasCoords =
    mosque?.latitude != null &&
    mosque?.longitude != null &&
    Number.isFinite(mosque.latitude) &&
    Number.isFinite(mosque.longitude)

  const displayGov = useMemo(
    () => (mosque ? deriveGovernorate(mosque.governorate, mosque.address) : null),
    [mosque],
  )

  useEffect(() => {
    if (!mosque) {
      setPageMeta({
        title: 'صفحة المسجد',
        subtitle: 'عرض الفيديو والموقع وبيانات الطبقة',
      })
      return
    }
    const subtitleParts = [
      displayGov,
      `معرف ${mosque.objectId}`,
    ].filter(Boolean)
    setPageMeta({
      title: mosque.name,
      subtitle: subtitleParts.join(' · '),
    })
    return () => setPageMeta(null)
  }, [mosque, displayGov, setPageMeta])

  const copyCoords = async () => {
    if (!hasCoords || !mosque) return
    const text = `${mosque.latitude!.toFixed(5)}, ${mosque.longitude!.toFixed(5)}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      showToast('error', 'تعذر النسخ', 'لم نتمكن من نسخ الإحداثيات إلى الحافظة.')
    }
  }

  const onSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!mosque) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      showToast('error', 'بيانات ناقصة', 'اسم المسجد مطلوب قبل الحفظ.')
      return
    }

    setBusy(true)
    try {
      let nextVideoUrl = videoUrl.trim()
      if (file) {
        const uploaded = await uploadMosqueVideo(
          file,
          `mosque-${mosque.objectId}`,
        )
        nextVideoUrl = uploaded.url
      }

      const govValue =
        governorate.trim() ||
        deriveGovernorate(undefined, address) ||
        undefined

      const previousVideoUrl = (mosque.videoUrl || '').trim()
      const videoChanged = nextVideoUrl !== previousVideoUrl

      let updated = await updateMosque(mosque.objectId, {
        name: trimmedName,
        governorate: govValue,
        govCode: govValue ? getGovernorateCode(govValue) : null,
        address: address.trim(),
        ...(videoChanged
          ? { videoUrl: nextVideoUrl ? nextVideoUrl : null }
          : {}),
      })

      if (
        nextVideoUrl &&
        videoChanged &&
        !(updated.videoUrl || '').trim()
      ) {
        updated = await linkMosqueVideo(mosque.objectId, nextVideoUrl)
      }

      const derived = deriveGovernorate(updated.governorate, updated.address)
      const next = { ...updated, governorate: derived ?? updated.governorate }
      setMosque(next)
      setName(next.name)
      setGovernorate(derived ?? '')
      setAddress(next.address)
      setVideoUrl(next.videoUrl || '')
      setFile(null)
      setEditing(false)
      showToast(
        'success',
        'تم الحفظ بنجاح',
        videoChanged && !nextVideoUrl
          ? `تم حذف رابط الفيديو من «${next.name}» على الطبقة والفهرس.`
          : `تم تحديث بيانات «${next.name}» على الطبقة والفهرس.`,
      )
      void reloadCatalog()
    } catch (err) {
      showToast(
        'error',
        'تعذر الحفظ',
        err instanceof Error ? err.message : 'حدث خطأ أثناء تحديث بيانات المسجد.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (status === 'loading') {
    return <LoadingState message="جاري فتح صفحة المسجد..." />
  }

  if (status === 'error' || !mosque) {
    return (
      <EmptyState
        icon="fa-triangle-exclamation"
        title="تعذر فتح صفحة المسجد"
        description={error ?? 'تحقق من المعرف ثم أعد المحاولة.'}
        action={
          <div className="mosque-landing-cta">
            <Button
              type="button"
              variant="muted"
              onClick={() => navigate('/manage')}
            >
              العودة للإدارة
            </Button>
            <Button type="button" onClick={() => void load()}>
              إعادة المحاولة
            </Button>
          </div>
        }
      />
    )
  }

  return (
    <div className="mosque-landing">
      {toast ? (
        <div
          className={`mosque-landing-toast is-${toast.tone}`}
          role="status"
          aria-live="polite"
        >
          <span className="mosque-landing-toast-icon" aria-hidden>
            <i
              className={`fa-solid ${toast.tone === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}`}
            />
          </span>
          <div className="mosque-landing-toast-copy">
            <strong>{toast.title}</strong>
            <p>{toast.message}</p>
          </div>
          <button
            type="button"
            className="mosque-landing-toast-close"
            aria-label="إغلاق الإشعار"
            onClick={() => setToast(null)}
          >
            <i className="fa-solid fa-xmark" aria-hidden />
          </button>
          <span className="mosque-landing-toast-progress" aria-hidden />
        </div>
      ) : null}

      <section className="mosque-landing-hero" aria-label={mosque.name}>
        <div className="mosque-landing-hero-media">
          {mosque.videoUrl ? (
            <VideoPlayer
              id={mosque.id}
              name={mosque.name}
              videoUrl={mosque.videoUrl}
              videoType={mosque.videoType}
              governorate={displayGov ?? ''}
              active
              showGovernorate={false}
              heroMode
            />
          ) : (
            <div className="mosque-landing-hero-empty" aria-hidden>
              <i className="fa-solid fa-mosque" />
            </div>
          )}
        </div>

        <div className="mosque-landing-hero-veil" aria-hidden />

        <div className="mosque-landing-hero-content">
          <Link to="/manage" className="mosque-landing-back">
            <i className="fa-solid fa-arrow-right" aria-hidden />
            العودة لإدارة المساجد
          </Link>
          <p className="mosque-landing-kicker">
            {mosque.hasVideo ? 'تصوير جوي مربوط' : 'بانتظار ربط الفيديو'}
            {displayGov ? (
              <>
                <span aria-hidden>·</span>
                {displayGov}
              </>
            ) : null}
          </p>
          <h1>{mosque.name}</h1>
          {mosque.address?.trim() ? (
            <p className="mosque-landing-lead">{mosque.address.trim()}</p>
          ) : null}
          <div className="mosque-landing-cta">
            {!editing ? (
              <Button type="button" onClick={() => setEditing(true)}>
                <i className="fa-solid fa-pen" aria-hidden />
                تعديل البيانات
              </Button>
            ) : null}
            {mosque.videoUrl ? (
              <button
                type="button"
                className="btn btn-ghost-light"
                onClick={() => setVideoExpanded(true)}
              >
                <i className="fa-solid fa-expand" aria-hidden />
                عرض الفيديو بملء الشاشة
              </button>
            ) : null}
            {mapHref ? (
              <a
                className="btn btn-ghost-light"
                href={mapHref}
                target="_blank"
                rel="noreferrer"
              >
                <i className="fa-solid fa-diamond-turn-right" aria-hidden />
                الاتجاهات
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <div className="mosque-landing-shell">
        <div className="mosque-landing-split">
        <section className="mosque-landing-body">
          {!editing ? (
            <ul className="mosque-landing-facts" aria-label="بيانات المسجد">
              {mosque.address?.trim() ? (
                <li className="mosque-fact">
                  <span className="mosque-fact-icon" aria-hidden>
                    <i className="fa-solid fa-location-dot" />
                  </span>
                  <div>
                    <span className="mosque-fact-label">العنوان</span>
                    <strong className="mosque-fact-value">
                      {mosque.address.trim()}
                    </strong>
                  </div>
                </li>
              ) : null}

              {displayGov ? (
                <li className="mosque-fact">
                  <span className="mosque-fact-icon" aria-hidden>
                    <i className="fa-solid fa-map" />
                  </span>
                  <div>
                    <span className="mosque-fact-label">المحافظة</span>
                    <strong className="mosque-fact-value">{displayGov}</strong>
                  </div>
                </li>
              ) : null}

              <li className="mosque-fact">
                <span className="mosque-fact-icon" aria-hidden>
                  <i className="fa-solid fa-hashtag" />
                </span>
                <div>
                  <span className="mosque-fact-label">معرف الطبقة</span>
                  <strong className="mosque-fact-value" dir="ltr">
                    {mosque.objectId}
                  </strong>
                </div>
              </li>

              {hasCoords ? (
                <li className="mosque-fact mosque-fact-coords">
                  <span className="mosque-fact-icon" aria-hidden>
                    <i className="fa-solid fa-crosshairs" />
                  </span>
                  <div>
                    <span className="mosque-fact-label">
                      الإحداثيات (خط العرض / خط الطول)
                    </span>
                    <div className="mosque-fact-coords-row">
                      <strong className="mosque-fact-value" dir="ltr">
                        {mosque.latitude!.toFixed(5)},{' '}
                        {mosque.longitude!.toFixed(5)}
                      </strong>
                      <button
                        type="button"
                        className="mosque-copy-btn"
                        onClick={() => void copyCoords()}
                      >
                        <i
                          className={`fa-solid ${copied ? 'fa-check' : 'fa-copy'}`}
                          aria-hidden
                        />
                        {copied ? 'تم النسخ' : 'نسخ'}
                      </button>
                    </div>
                  </div>
                </li>
              ) : null}
            </ul>
          ) : (
            <form className="mosque-landing-edit" onSubmit={(e) => void onSave(e)}>
              <div className="mosque-landing-edit-head">
                <h2>تعديل بيانات المسجد</h2>
                <p>تُحفظ التغييرات مباشرة على الطبقة والفهرس.</p>
              </div>
              <div className="manage-edit-grid">
                <div className="field">
                  <label htmlFor="landing-name">
                    اسم المسجد <span className="req">*</span>
                  </label>
                  <input
                    id="landing-name"
                    className="input"
                    required
                    value={name}
                    disabled={busy}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="landing-gov">المحافظة</label>
                  <GovernorateSelect
                    id="landing-gov"
                    value={governorate}
                    disabled={busy}
                    emptyLabel="اختر المحافظة"
                    onChange={setGovernorate}
                  />
                </div>
                <div className="field field-span">
                  <label htmlFor="landing-address">العنوان</label>
                  <input
                    id="landing-address"
                    className="input"
                    value={address}
                    disabled={busy}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
                <div className="field field-span">
                  <label htmlFor="landing-file">رفع فيديو جديد</label>
                  <input
                    id="landing-file"
                    type="file"
                    accept="video/mp4,video/*,.mp4"
                    disabled={busy}
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="field field-span">
                  <label htmlFor="landing-video-url">رابط الفيديو</label>
                  <input
                    id="landing-video-url"
                    type="url"
                    className="input"
                    value={videoUrl}
                    disabled={busy}
                    onChange={(e) => setVideoUrl(e.target.value)}
                  />
                </div>
              </div>
              <div className="mosque-landing-cta">
                <Button
                  type="button"
                  variant="muted"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false)
                    setName(mosque.name)
                    setGovernorate(displayGov ?? '')
                    setAddress(mosque.address)
                    setVideoUrl(mosque.videoUrl || '')
                    setFile(null)
                  }}
                >
                  إلغاء
                </Button>
                <Button type="submit" disabled={busy}>
                  <i className="fa-solid fa-floppy-disk" aria-hidden />
                  {busy ? 'جاري الحفظ…' : 'حفظ التعديلات'}
                </Button>
              </div>
            </form>
          )}
        </section>

        <section
          className="mosque-landing-map-band"
          aria-label="الموقع على الخريطة"
        >
          <div className="mosque-landing-map-head">
            <div>
              <h2>الموقع على الخريطة</h2>
              <p>إحداثيات المسجد كما هي مسجّلة على طبقة ArcGIS</p>
            </div>
            <div className="mosque-landing-map-actions">
              {hasCoords ? (
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => setMapExpanded(true)}
                >
                  <i className="fa-solid fa-up-right-and-down-left-from-center" aria-hidden />
                  تكبير الخريطة
                </button>
              ) : null}
              {mapHref ? (
                <a
                  className="btn btn-soft mosque-map-external"
                  href={mapHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  <i className="fa-solid fa-map-location-dot" aria-hidden />
                  فتح في خرائط جوجل
                </a>
              ) : null}
            </div>
          </div>
          <div className="mosque-landing-map-frame">
            {hasCoords ? (
              <MosqueMap
                name={mosque.name}
                latitude={mosque.latitude!}
                longitude={mosque.longitude!}
                objectId={mosque.objectId}
                address={mosque.address}
                governorate={displayGov}
                hasVideo={mosque.hasVideo}
                mapUrl={mapHref}
                className="mosque-landing-map"
              />
            ) : (
              <div className="mosque-landing-map-empty">
                <i className="fa-solid fa-map" aria-hidden />
                <p>لا تتوفر إحداثيات لهذا المسجد في الطبقة.</p>
              </div>
            )}
          </div>
        </section>
        </div>
      </div>

      {videoExpanded && mosque.videoUrl ? (
        <div
          className="mosque-expand-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`فيديو ${mosque.name}`}
        >
          <div className="mosque-expand-toolbar">
            <p>{mosque.name}</p>
            <button
              type="button"
              className="btn btn-ghost-light"
              onClick={() => setVideoExpanded(false)}
            >
              <i className="fa-solid fa-xmark" aria-hidden />
              إغلاق
            </button>
          </div>
          <div className="mosque-expand-video">
            <VideoPlayer
              id={`${mosque.id}-fs`}
              name={mosque.name}
              videoUrl={mosque.videoUrl}
              videoType={mosque.videoType}
              governorate={displayGov ?? ''}
              active
              showGovernorate={false}
            />
          </div>
        </div>
      ) : null}

      {mapExpanded && hasCoords ? (
        <div
          className="mosque-expand-overlay mosque-expand-overlay-map"
          role="dialog"
          aria-modal="true"
          aria-label={`خريطة ${mosque.name}`}
        >
          <div className="mosque-expand-toolbar">
            <p>موقع {mosque.name}</p>
            <div className="mosque-landing-map-actions">
              {mapHref ? (
                <a
                  className="btn btn-ghost-light"
                  href={mapHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  <i className="fa-solid fa-map-location-dot" aria-hidden />
                  خرائط جوجل
                </a>
              ) : null}
              <button
                type="button"
                className="btn btn-ghost-light"
                onClick={() => setMapExpanded(false)}
              >
                <i className="fa-solid fa-xmark" aria-hidden />
                إغلاق
              </button>
            </div>
          </div>
          <div className="mosque-expand-map">
            <MosqueMap
              key="mosque-map-expanded"
              name={mosque.name}
              latitude={mosque.latitude!}
              longitude={mosque.longitude!}
              objectId={mosque.objectId}
              address={mosque.address}
              governorate={displayGov}
              hasVideo={mosque.hasVideo}
              mapUrl={mapHref}
              className="mosque-landing-map-expanded"
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

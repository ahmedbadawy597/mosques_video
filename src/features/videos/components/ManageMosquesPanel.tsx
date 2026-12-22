import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { FieldError } from '@/components/ui/FieldError'
import { Modal } from '@/components/common/Modal'
import { EmptyState } from '@/components/common/EmptyState'
import { useFormErrors } from '@/hooks/useFormErrors'
import { getGovernorateCode } from '@/constants/governorates'
import { GovernorateSelect } from '@/components/ui/GovernorateSelect'
import { useVideos } from '@/app/providers/VideosProvider'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { ApiError } from '@/lib/api/types'
import { isSpecified } from '@/utils/isSpecified'
import { toSafeHref } from '@/utils/safeUrl'
import {
  validateCreateOptionalVideo,
  validateGovernorateRequired,
  validateLatitude,
  validateLongitude,
  validateMosqueName,
  validateVideoFile,
  validateVideoSource,
} from '@/utils/validation'
import {
  createMosque,
  deleteMosque,
  findMosqueAtLocation,
  getMosqueIndexStats,
  linkMosqueVideo,
  searchMosques,
  syncMosqueIndex,
  uploadMosqueVideo,
} from '../services/mosquesApi'
import type { VideoRecord } from '../types'
import {
  DUPLICATE_MOSQUE_LOCATION_MESSAGE,
  DUPLICATE_MOSQUE_NAME_LOCATION_MESSAGE,
  duplicateMosqueNameMessage,
  isSameMapLocation,
  normalizeMosqueName,
} from '../utils/mosqueDuplicate'
import {
  BOUNDARY_UNAVAILABLE_MESSAGE,
  isPointInsideGovernorate,
  loadGovernorateBoundary,
  outsideGovernorateMessage,
} from '../services/governorateBoundary'
import type { Feature } from 'geojson'
import { LocationPickerMap } from './LocationPickerMap'
import './manage-mosques.css'

type ManageTab = 'link' | 'create'

const PAGE_SIZE = 40

interface Toast {
  title: string
  message: string
}

async function findCreateDuplicateMessage(
  latitude: number,
  longitude: number,
  name: string,
  governorate: string,
): Promise<string | null> {
  try {
    const duplicate = await findMosqueAtLocation(
      latitude,
      longitude,
      name,
      governorate,
      getGovernorateCode(governorate) ?? undefined,
    )
    if (!duplicate) return null
    const samePoint = isSameMapLocation(
      latitude,
      longitude,
      duplicate.latitude,
      duplicate.longitude,
    )
    if (samePoint) return DUPLICATE_MOSQUE_LOCATION_MESSAGE
    if (normalizeMosqueName(duplicate.name) === normalizeMosqueName(name)) {
      return duplicateMosqueNameMessage(governorate || duplicate.governorate)
    }
    return DUPLICATE_MOSQUE_NAME_LOCATION_MESSAGE
  } catch {
    return null
  }
}

function isDuplicateMosqueError(err: unknown, message: string): boolean {
  if (err instanceof ApiError && (err.status === 409 || err.code === 'CONFLICT')) {
    return true
  }
  return message.includes('نفس الموقع') || message.includes('بنفس الاسم')
}

export function ManageMosquesPanel() {
  const navigate = useNavigate()
  const { reload: reloadCatalog } = useVideos()
  const [tab, setTab] = useState<ManageTab>('link')
  const [toast, setToast] = useState<Toast | null>(null)
  const [busy, setBusy] = useState(false)

  const [search, setSearch] = useState('')
  const [governorate, setGovernorate] = useState('')
  const [videoFilter, setVideoFilter] = useState<'all' | 'with' | 'without'>(
    'without',
  )
  const debouncedSearch = useDebouncedValue(search, 300)
  const [page, setPage] = useState(1)
  const [hits, setHits] = useState<VideoRecord[]>([])
  const [listTotal, setListTotal] = useState(0)
  const [listLoading, setListLoading] = useState(false)
  const [selected, setSelected] = useState<VideoRecord | null>(null)
  const [videoUrl, setVideoUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [pendingDelete, setPendingDelete] = useState<VideoRecord | null>(null)

  const openMosquePage = (mosque: VideoRecord) => {
    navigate(`/manage/mosques/${mosque.objectId}`)
  }

  const [createForm, setCreateForm] = useState({
    name: '',
    governorate: '',
    address: '',
    longitude: '',
    latitude: '',
    videoUrl: '',
  })
  const [createFile, setCreateFile] = useState<File | null>(null)
  const [createMapExpanded, setCreateMapExpanded] = useState(false)
  const [createDuplicateError, setCreateDuplicateError] = useState<string | null>(
    null,
  )
  const [governorateBoundary, setGovernorateBoundary] = useState<Feature | null>(
    null,
  )
  const [boundaryStatus, setBoundaryStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle')
  const [boundaryError, setBoundaryError] = useState<string | null>(null)
  const [boundaryChecking, setBoundaryChecking] = useState(false)
  const [rejectedPickMessage, setRejectedPickMessage] = useState<string | null>(
    null,
  )
  const boundaryCheckRef = useRef(0)

  const linkFields = useFormErrors(['videoUrl', 'videoFile'] as const)
  const createFields = useFormErrors([
    'name',
    'governorate',
    'latitude',
    'longitude',
    'video',
  ] as const)

  const createFormValid = useMemo(
    () =>
      !validateMosqueName(createForm.name) &&
      !validateGovernorateRequired(createForm.governorate) &&
      !validateLatitude(createForm.latitude) &&
      !validateLongitude(createForm.longitude) &&
      !validateCreateOptionalVideo(createFile, createForm.videoUrl),
    [createForm, createFile],
  )

  const linkFormValid = useMemo(() => {
    const fileErr = validateVideoFile(file)
    if (fileErr) return false
    if (file) return true
    return validateVideoSource(null, videoUrl) === null
  }, [file, videoUrl])

  const openUpload = (mosque: VideoRecord) => {
    setSelected(mosque)
    setVideoUrl('')
    setFile(null)
    linkFields.reset()
  }

  const closeUpload = (force = false) => {
    if (busy && !force) return
    setSelected(null)
    setVideoUrl('')
    setFile(null)
    linkFields.reset()
  }

  const [indexStats, setIndexStats] = useState<{
    total: number
    withVideo: number
    withoutVideo: number
    syncRunning: boolean
  } | null>(null)

  const refreshStats = useCallback(async () => {
    try {
      setIndexStats(await getMosqueIndexStats())
    } catch {
      setIndexStats(null)
    }
  }, [])

  const refreshList = useCallback(async () => {
    setListLoading(true)
    try {
      const hasVideo =
        videoFilter === 'with'
          ? true
          : videoFilter === 'without'
            ? false
            : undefined
      const result = await searchMosques({
        q: debouncedSearch,
        governorate: governorate || undefined,
        hasVideo,
        page,
        pageSize: PAGE_SIZE,
      })
      setHits(result.items)
      setListTotal(result.meta.total)
    } catch (err) {
      setHits([])
      setListTotal(0)
      setToast({
        title: 'تعذر البحث',
        message:
          err instanceof Error ? err.message : 'فشل تحميل قائمة المساجد',
      })
    } finally {
      setListLoading(false)
    }
  }, [debouncedSearch, governorate, videoFilter, page])

  const closeDeleteConfirm = (force = false) => {
    if (busy && !force) return
    setPendingDelete(null)
  }

  const onConfirmDelete = async () => {
    if (!pendingDelete) return
    setBusy(true)
    try {
      const result = await deleteMosque(pendingDelete.objectId)
      setPendingDelete(null)
      setToast({
        title: 'تم الحذف',
        message: result.videoDeleted
          ? `حُذف «${result.name}» من الطبقة والفهرس مع ملف الفيديو.`
          : `حُذف «${result.name}» من الطبقة والفهرس.`,
      })
      await refreshList()
      await refreshStats()
      void reloadCatalog()
    } catch (err) {
      setToast({
        title: 'تعذر الحذف',
        message:
          err instanceof Error ? err.message : 'حدث خطأ أثناء حذف المسجد.',
      })
      setPendingDelete(null)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, governorate, videoFilter])

  useEffect(() => {
    void refreshList()
  }, [refreshList])

  useEffect(() => {
    void refreshStats()
  }, [refreshStats])

  useEffect(() => {
    if (!selected || tab !== 'link') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeUpload()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, tab, busy])

  useEffect(() => {
    if (tab !== 'create') setCreateMapExpanded(false)
  }, [tab])

  useEffect(() => {
    if (!createMapExpanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreateMapExpanded(false)
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [createMapExpanded])

  const resolveVideoUrl = async (
    existingUrl: string,
    uploadFile: File | null,
    prefix?: string,
  ): Promise<string> => {
    const trimmed = existingUrl.trim()
    if (uploadFile) {
      const uploaded = await uploadMosqueVideo(uploadFile, prefix)
      return uploaded.url
    }
    if (!trimmed) {
      throw new Error('ارفع ملفاً أو الصق رابط فيديو صالح')
    }
    return trimmed
  }

  const onLinkVideo = async (event: FormEvent) => {
    event.preventDefault()
    if (!selected) return
    const ok = linkFields.validateAll({
      videoFile: () => validateVideoFile(file),
      videoUrl: () =>
        file ? null : validateVideoSource(null, videoUrl),
    })
    if (!ok) return
    setBusy(true)
    try {
      const url = await resolveVideoUrl(
        videoUrl,
        file,
        `mosque-${selected.objectId}`,
      )
      await linkMosqueVideo(selected.objectId, url)
      setToast({
        title: 'تم الربط',
        message: `تم ربط الفيديو بـ «${selected.name}» على الطبقة والفهرس.`,
      })
      closeUpload(true)
      await Promise.all([refreshList(), refreshStats(), reloadCatalog()])
    } catch (err) {
      setToast({
        title: 'فشل الربط',
        message: err instanceof Error ? err.message : 'تعذر ربط الفيديو',
      })
    } finally {
      setBusy(false)
    }
  }

  const onCreateMosque = async (event: FormEvent) => {
    event.preventDefault()
    const ok = createFields.validateAll({
      name: () => validateMosqueName(createForm.name),
      governorate: () => validateGovernorateRequired(createForm.governorate),
      latitude: () => validateLatitude(createForm.latitude),
      longitude: () => validateLongitude(createForm.longitude),
      video: () => validateCreateOptionalVideo(createFile, createForm.videoUrl),
    })
    if (!ok) return

    const name = createForm.name.trim()
    const longitude = Number(createForm.longitude)
    const latitude = Number(createForm.latitude)
    setCreateDuplicateError(null)
    setBusy(true)
    try {
      if (boundaryStatus !== 'ready') {
        setBoundaryError(
          boundaryStatus === 'error'
            ? 'تعذر تحميل حدود المحافظة من طبقة المحافظات. حاول اختيار المحافظة مرة أخرى.'
            : 'انتظر حتى يتم تحميل حدود المحافظة على الخريطة.',
        )
        return
      }
      const insideBoundary = await checkCreateBoundary(latitude, longitude)
      if (!insideBoundary) return
      setBoundaryError(null)

      const duplicateMessage = await findCreateDuplicateMessage(
        latitude,
        longitude,
        name,
        createForm.governorate,
      )
      if (duplicateMessage) {
        showCreateDuplicateError(duplicateMessage)
        return
      }

      let url: string | undefined
      if (createFile || createForm.videoUrl.trim()) {
        url = await resolveVideoUrl(
          createForm.videoUrl,
          createFile,
          'mosque-new',
        )
      }
      const created = await createMosque({
        name,
        governorate: createForm.governorate || undefined,
        govCode: getGovernorateCode(createForm.governorate) ?? undefined,
        address: createForm.address.trim() || undefined,
        longitude,
        latitude,
        videoUrl: url,
      })
      setToast({
        title: 'تمت الإضافة',
        message: `أُضيف «${created.name}» إلى الخريطة${url ? ' مع الفيديو' : ''}.`,
      })
      setCreateForm({
        name: '',
        governorate: '',
        address: '',
        longitude: '',
        latitude: '',
        videoUrl: '',
      })
      setCreateFile(null)
      setCreateDuplicateError(null)
      setBoundaryError(null)
      setRejectedPickMessage(null)
      createFields.reset()
      setTab('link')
      await Promise.all([refreshList(), refreshStats(), reloadCatalog()])
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'تعذر إنشاء المسجد'
      if (isDuplicateMosqueError(err, message)) {
        showCreateDuplicateError(message || DUPLICATE_MOSQUE_LOCATION_MESSAGE)
        return
      }
      setToast({
        title: 'فشل الإنشاء',
        message,
      })
    } finally {
      setBusy(false)
    }
  }

  const showCreateDuplicateError = (message: string) => {
    setCreateDuplicateError(message)
    createFields.setFieldError('name', message)
    createFields.setFieldError('latitude', message)
    createFields.setFieldError('longitude', message)
    setToast({
      title: 'تعذر الحفظ',
      message,
    })
  }

  const clearCreateDuplicateError = () => {
    if (!createDuplicateError) return
    setCreateDuplicateError(null)
    createFields.setFieldError('name', null)
    createFields.setFieldError('latitude', null)
    createFields.setFieldError('longitude', null)
  }

  const onSyncIndex = async () => {
    setBusy(true)
    try {
      const result = await syncMosqueIndex()
      setToast({
        title: 'اكتملت المزامنة',
        message: `تم فهرسة ${result.synced} مسجداً خلال ${Math.round(result.durationMs / 1000)} ث.`,
      })
      await Promise.all([refreshList(), refreshStats(), reloadCatalog()])
    } catch (err) {
      setToast({
        title: 'فشلت المزامنة',
        message:
          err instanceof Error ? err.message : 'تعذر مزامنة فهرس المساجد',
      })
    } finally {
      setBusy(false)
    }
  }

  const createLat =
    createForm.latitude.trim() !== '' &&
    Number.isFinite(Number(createForm.latitude))
      ? Number(createForm.latitude)
      : null
  const createLng =
    createForm.longitude.trim() !== '' &&
    Number.isFinite(Number(createForm.longitude))
      ? Number(createForm.longitude)
      : null

  useEffect(() => {
    const governorate = createForm.governorate.trim()
    setBoundaryError(null)
    if (!governorate) {
      setGovernorateBoundary(null)
      setBoundaryStatus('idle')
      return
    }

    let cancelled = false
    setGovernorateBoundary(null)
    setBoundaryStatus('loading')
    loadGovernorateBoundary(governorate)
      .then((feature) => {
        if (cancelled) return
        setGovernorateBoundary(feature)
        setBoundaryStatus('ready')
      })
      .catch(() => {
        if (cancelled) return
        setGovernorateBoundary(null)
        setBoundaryStatus('error')
        setBoundaryError(
          'تعذر تحميل حدود المحافظة من طبقة المحافظات. حاول اختيار المحافظة مرة أخرى.',
        )
      })

    return () => {
      cancelled = true
    }
  }, [createForm.governorate])

  const checkCreateBoundary = useCallback(
    async (latitude: number, longitude: number): Promise<boolean> => {
      const governorate = createForm.governorate.trim()
      if (!governorate) return true
      try {
        const inside = await isPointInsideGovernorate(
          governorate,
          latitude,
          longitude,
        )
        if (!inside) {
          setBoundaryError(outsideGovernorateMessage(governorate))
        }
        return inside
      } catch {
        setBoundaryError(BOUNDARY_UNAVAILABLE_MESSAGE)
        return false
      }
    },
    [createForm.governorate],
  )

  const canPickCreateLocation = useCallback(
    async (latitude: number, longitude: number) => {
      if (!createForm.governorate.trim()) {
        setBoundaryError('اختر المحافظة أولاً لتحديد موقع داخل حدودها.')
        return false
      }
      if (boundaryStatus !== 'ready') {
        setBoundaryError(
          boundaryStatus === 'error'
            ? 'تعذر تحميل حدود المحافظة من طبقة المحافظات. حاول اختيار المحافظة مرة أخرى.'
            : 'جاري تحميل حدود المحافظة. انتظر حتى تظهر الحدود على الخريطة.',
        )
        return false
      }
      setBoundaryChecking(true)
      try {
        const governorate = createForm.governorate.trim()
        let inside = false
        try {
          inside = await isPointInsideGovernorate(
            governorate,
            latitude,
            longitude,
          )
        } catch {
          setRejectedPickMessage(BOUNDARY_UNAVAILABLE_MESSAGE)
          return false
        }
        if (!inside) {
          setRejectedPickMessage(
            `لا يمكن وضع النقطة خارج حدود ${governorate}. اختر نقطة داخل حدود المحافظة.`,
          )
          return false
        }
        setRejectedPickMessage(null)
        setBoundaryError(null)
        return true
      } finally {
        setBoundaryChecking(false)
      }
    },
    [boundaryStatus, createForm.governorate],
  )

  useEffect(() => {
    const governorate = createForm.governorate.trim()
    if (
      !governorate ||
      boundaryStatus !== 'ready' ||
      createLat == null ||
      createLng == null ||
      validateLatitude(createForm.latitude) ||
      validateLongitude(createForm.longitude)
    ) {
      return
    }

    const sequence = ++boundaryCheckRef.current
    const timer = window.setTimeout(() => {
      setBoundaryChecking(true)
      void checkCreateBoundary(createLat, createLng)
        .then((inside) => {
          if (sequence !== boundaryCheckRef.current) return
          if (inside) {
            setBoundaryError(null)
            setRejectedPickMessage(null)
          }
        })
        .finally(() => {
          if (sequence === boundaryCheckRef.current) setBoundaryChecking(false)
        })
    }, 400)

    return () => {
      window.clearTimeout(timer)
    }
  }, [
    boundaryStatus,
    checkCreateBoundary,
    createForm.governorate,
    createForm.latitude,
    createForm.longitude,
    createLat,
    createLng,
  ])

  const pickCreateLocation = (lat: number, lng: number) => {
    const latitude = lat.toFixed(6)
    const longitude = lng.toFixed(6)
    clearCreateDuplicateError()
    setCreateForm((p) => ({
      ...p,
      latitude,
      longitude,
    }))
    if (createFields.shouldShow('latitude')) {
      createFields.validateField('latitude', () => validateLatitude(latitude))
    }
    if (createFields.shouldShow('longitude')) {
      createFields.validateField('longitude', () => validateLongitude(longitude))
    }
  }

  return (
    <div className="manage-page">
      <section className="surface-card manage-toolbar">
        <div className="manage-toolbar-head">
          <div>
            <h3>
              <i className="fa-solid fa-mosque" aria-hidden />
              إدارة المساجد والفيديو
            </h3>
            <p>
              ابحث في طبقة المساجد، ارفع الفيديو إلى التخزين، واربطه بحقل الفيديو
              على الخريطة — بدون StoryMaps.
            </p>
          </div>
          <Button
            type="button"
            variant="soft"
            disabled={busy || indexStats?.syncRunning}
            onClick={() => void onSyncIndex()}
          >
            <i className="fa-solid fa-rotate" aria-hidden />
            {indexStats?.syncRunning ? 'جاري المزامنة…' : 'مزامنة الفهرس'}
          </Button>
        </div>

        {indexStats ? (
          <div className="manage-stats" aria-label="إحصاءات الفهرس">
            <div>
              <span>الإجمالي</span>
              <strong>{indexStats.total}</strong>
            </div>
            <div>
              <span>بفيديو</span>
              <strong>{indexStats.withVideo}</strong>
            </div>
            <div>
              <span>بدون فيديو</span>
              <strong>{indexStats.withoutVideo}</strong>
            </div>
          </div>
        ) : null}

        <div className="manage-tabs" role="tablist" aria-label="وضع الإدارة">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'link'}
            className={tab === 'link' ? 'is-active' : ''}
            onClick={() => setTab('link')}
          >
            <i className="fa-solid fa-link" aria-hidden />
            ربط فيديو بمسجد
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'create'}
            className={tab === 'create' ? 'is-active' : ''}
            onClick={() => setTab('create')}
          >
            <i className="fa-solid fa-circle-plus" aria-hidden />
            إضافة مسجد جديد
          </button>
        </div>
      </section>

      {tab === 'link' ? (
        <>
          <section className="surface-card manage-toolbar">
            <div className="manage-filters">
              <div className="field">
                <label htmlFor="manage-search">بحث بالاسم</label>
                <input
                  id="manage-search"
                  className="input"
                  value={search}
                  maxLength={200}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="اسم المسجد..."
                />
              </div>
              <div className="field">
                <label htmlFor="manage-gov">المحافظة</label>
                <GovernorateSelect
                  id="manage-gov"
                  value={governorate}
                  onChange={setGovernorate}
                  emptyLabel="جميع المحافظات"
                />
              </div>
              <div className="field">
                <label htmlFor="manage-video-filter">حالة الفيديو</label>
                <select
                  id="manage-video-filter"
                  className="select"
                  value={videoFilter}
                  onChange={(e) =>
                    setVideoFilter(e.target.value as typeof videoFilter)
                  }
                >
                  <option value="without">بدون فيديو</option>
                  <option value="with">بفيديو</option>
                  <option value="all">الكل</option>
                </select>
              </div>
            </div>
          </section>

          {listLoading && hits.length === 0 ? (
            <EmptyState title="جاري البحث…" description="يتم الاستعلام من فهرس المساجد." />
          ) : hits.length === 0 ? (
            <EmptyState
              title="لا توجد مساجد"
              description="جرّب تغيير الفلاتر أو زامن الفهرس من ArcGIS."
            />
          ) : (
            <section className="surface-card manage-table-wrap">
              <div className="manage-table-head">
                <h4>نتائج البحث</h4>
                <span className="badge">
                  {listTotal === 0
                    ? '0'
                    : `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, listTotal)} من ${listTotal}`}
                </span>
              </div>

              <div className="manage-mobile-list">
                {hits.map((mosque) => (
                  <article
                    key={mosque.id}
                    className={`manage-mobile-card${selected?.id === mosque.id ? ' is-selected' : ''}`}
                  >
                    <div className="manage-mobile-card-top">
                      <h5>{mosque.name}</h5>
                      <span
                        className={`manage-source${mosque.hasVideo ? ' is-local' : ''}`}
                      >
                        {mosque.hasVideo ? 'بفيديو' : 'بدون فيديو'}
                      </span>
                    </div>
                    <p className="manage-mobile-meta">
                      {mosque.governorate}
                      {mosque.address ? (
                        <>
                          <span aria-hidden>·</span>
                          {mosque.address}
                        </>
                      ) : null}
                    </p>
                    <div className="manage-row-actions">
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => openUpload(mosque)}
                      >
                        <i
                          className={`fa-solid ${mosque.hasVideo ? 'fa-arrows-rotate' : 'fa-cloud-arrow-up'}`}
                          aria-hidden
                        />
                        {mosque.hasVideo ? 'تغيير الفيديو' : 'رفع فيديو'}
                      </Button>
                      <Button
                        type="button"
                        variant="soft"
                        onClick={() => openMosquePage(mosque)}
                      >
                        <i className="fa-solid fa-eye" aria-hidden />
                        فتح الصفحة
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        className="manage-delete-btn"
                        disabled={busy}
                        onClick={() => setPendingDelete(mosque)}
                      >
                        <i className="fa-solid fa-trash-can" aria-hidden />
                        حذف
                      </Button>
                      {isSpecified(mosque.mapUrl) ? (
                        <a
                          className="manage-sublink"
                          href={toSafeHref(mosque.mapUrl) ?? undefined}
                          target="_blank"
                          rel="noreferrer"
                        >
                          الموقع
                        </a>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>

              <div className="manage-table-scroll">
                <table className="manage-table">
                  <thead>
                    <tr>
                      <th>اسم المسجد</th>
                      <th>المحافظة</th>
                      <th>الفيديو</th>
                      <th>إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hits.map((mosque) => (
                      <tr
                        key={mosque.id}
                        className={
                          selected?.id === mosque.id ? 'is-selected' : undefined
                        }
                      >
                        <td>
                          <strong className="manage-name">{mosque.name}</strong>
                          {mosque.address ? (
                            <span className="manage-address">{mosque.address}</span>
                          ) : null}
                        </td>
                        <td>{mosque.governorate}</td>
                        <td>
                          <span
                            className={`manage-source${mosque.hasVideo ? ' is-local' : ''}`}
                          >
                            {mosque.hasVideo ? 'مربوط' : 'غير مربوط'}
                          </span>
                        </td>
                        <td>
                          <div className="manage-row-actions">
                            <Button
                              type="button"
                              variant="primary"
                              onClick={() => openUpload(mosque)}
                            >
                              <i
                                className={`fa-solid ${mosque.hasVideo ? 'fa-arrows-rotate' : 'fa-cloud-arrow-up'}`}
                                aria-hidden
                              />
                              {mosque.hasVideo
                                ? 'تغيير الفيديو'
                                : 'رفع فيديو'}
                            </Button>
                            <Button
                              type="button"
                              variant="soft"
                              onClick={() => openMosquePage(mosque)}
                            >
                              <i className="fa-solid fa-eye" aria-hidden />
                              فتح الصفحة
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              className="manage-delete-btn"
                              disabled={busy}
                              onClick={() => setPendingDelete(mosque)}
                            >
                              <i className="fa-solid fa-trash-can" aria-hidden />
                              حذف
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {listTotal > PAGE_SIZE ? (
                <div className="manage-pagination" aria-label="تصفح الصفحات">
                  <div className="manage-pagination-actions">
                    <Button
                      type="button"
                      variant="soft"
                      disabled={listLoading || page <= 1}
                      onClick={() => setPage(1)}
                      aria-label="الصفحة الأولى"
                    >
                      <i className="fa-solid fa-angles-right" aria-hidden />
                      الأولى
                    </Button>
                    <Button
                      type="button"
                      variant="soft"
                      disabled={listLoading || page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <i className="fa-solid fa-arrow-right" aria-hidden />
                      السابق
                    </Button>
                  </div>
                  <span className="manage-pagination-meta">
                    صفحة {page} من {Math.max(1, Math.ceil(listTotal / PAGE_SIZE))}
                  </span>
                  <div className="manage-pagination-actions">
                    <Button
                      type="button"
                      variant="soft"
                      disabled={
                        listLoading ||
                        page >= Math.ceil(listTotal / PAGE_SIZE)
                      }
                      onClick={() =>
                        setPage((p) =>
                          Math.min(Math.ceil(listTotal / PAGE_SIZE), p + 1),
                        )
                      }
                    >
                      التالي
                      <i className="fa-solid fa-arrow-left" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="soft"
                      disabled={
                        listLoading ||
                        page >= Math.ceil(listTotal / PAGE_SIZE)
                      }
                      onClick={() =>
                        setPage(Math.max(1, Math.ceil(listTotal / PAGE_SIZE)))
                      }
                      aria-label="الصفحة الأخيرة"
                    >
                      الأخيرة
                      <i className="fa-solid fa-angles-left" aria-hidden />
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          )}

        </>
      ) : (
        <form
          className="surface-card manage-create-form"
          onSubmit={(e) => void onCreateMosque(e)}
        >
          <div className="manage-create-head">
            <span className="manage-create-head-icon" aria-hidden>
              <i className="fa-solid fa-map-location-dot" />
            </span>
            <div>
              <p className="manage-create-kicker">طبقة ArcGIS</p>
              <h3>مسجد جديد على الخريطة</h3>
              <p>
                أدخل البيانات ثم حدّد الموقع بالنقر على الخريطة — تُملأ الإحداثيات
                تلقائياً.
              </p>
            </div>
          </div>

          {createDuplicateError ? (
            <p className="manage-create-alert" role="alert">
              {createDuplicateError}
            </p>
          ) : null}

          {boundaryError || rejectedPickMessage ? (
            <p className="manage-create-alert" role="alert">
              {boundaryError || rejectedPickMessage}
            </p>
          ) : null}

          <div className="manage-create-layout">
            <div className="manage-create-fields">
              <div className="manage-edit-grid">
                <div
                  className={`field${createFields.showError('name') ? ' is-invalid' : ''}`}
                >
                  <label htmlFor="create-name">
                    اسم المسجد <span className="req">*</span>
                  </label>
                  <input
                    id="create-name"
                    className="input"
                    aria-invalid={Boolean(createFields.showError('name'))}
                    aria-describedby={
                      createFields.showError('name')
                        ? 'create-name-error'
                        : undefined
                    }
                    value={createForm.name}
                    onBlur={() =>
                      createFields.onBlur('name', () =>
                        validateMosqueName(createForm.name),
                      )
                    }
                    onChange={(e) => {
                      const name = e.target.value
                      clearCreateDuplicateError()
                      setCreateForm((p) => ({ ...p, name }))
                      if (createFields.shouldShow('name')) {
                        createFields.validateField('name', () =>
                          validateMosqueName(name),
                        )
                      }
                    }}
                  />
                  <FieldError
                    id="create-name-error"
                    message={createFields.showError('name')}
                  />
                </div>
                <div
                  className={`field${createFields.showError('governorate') ? ' is-invalid' : ''}`}
                >
                  <label htmlFor="create-gov">
                    المحافظة <span className="req">*</span>
                  </label>
                  <GovernorateSelect
                    id="create-gov"
                    value={createForm.governorate}
                    emptyLabel="اختر المحافظة"
                    allowEmpty
                    className={`select${createFields.showError('governorate') ? ' is-invalid' : ''}`}
                    aria-label="المحافظة"
                    onChange={(value) => {
                      setBoundaryError(null)
                      setRejectedPickMessage(null)
                      setCreateForm((p) => ({
                        ...p,
                        governorate: value,
                      }))
                      if (createFields.shouldShow('governorate')) {
                        createFields.validateField('governorate', () =>
                          validateGovernorateRequired(value),
                        )
                      }
                    }}
                    onBlur={(e) =>
                      createFields.onBlur('governorate', () =>
                        validateGovernorateRequired(e.target.value),
                      )
                    }
                  />
                  <FieldError
                    message={createFields.showError('governorate')}
                  />
                </div>
                <div className="field field-span">
                  <label htmlFor="create-address">العنوان</label>
                  <input
                    id="create-address"
                    className="input"
                    value={createForm.address}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, address: e.target.value }))
                    }
                  />
                </div>
                <div
                  className={`field${createFields.showError('latitude') ? ' is-invalid' : ''}`}
                >
                  <label htmlFor="create-lat">
                    خط العرض <span className="req">*</span>
                  </label>
                  <input
                    id="create-lat"
                    className="input"
                    dir="ltr"
                    inputMode="decimal"
                    placeholder="30.04440"
                    aria-invalid={Boolean(createFields.showError('latitude'))}
                    value={createForm.latitude}
                    onBlur={() =>
                      createFields.onBlur('latitude', () =>
                        validateLatitude(createForm.latitude),
                      )
                    }
                    onChange={(e) => {
                      const latitude = e.target.value
                      clearCreateDuplicateError()
                      setCreateForm((p) => ({ ...p, latitude }))
                      if (createFields.shouldShow('latitude')) {
                        createFields.validateField('latitude', () =>
                          validateLatitude(latitude),
                        )
                      }
                    }}
                  />
                  <FieldError message={createFields.showError('latitude')} />
                </div>
                <div
                  className={`field${createFields.showError('longitude') ? ' is-invalid' : ''}`}
                >
                  <label htmlFor="create-lng">
                    خط الطول <span className="req">*</span>
                  </label>
                  <input
                    id="create-lng"
                    className="input"
                    dir="ltr"
                    inputMode="decimal"
                    placeholder="31.23570"
                    aria-invalid={Boolean(createFields.showError('longitude'))}
                    value={createForm.longitude}
                    onBlur={() =>
                      createFields.onBlur('longitude', () =>
                        validateLongitude(createForm.longitude),
                      )
                    }
                    onChange={(e) => {
                      const longitude = e.target.value
                      clearCreateDuplicateError()
                      setCreateForm((p) => ({ ...p, longitude }))
                      if (createFields.shouldShow('longitude')) {
                        createFields.validateField('longitude', () =>
                          validateLongitude(longitude),
                        )
                      }
                    }}
                  />
                  <FieldError message={createFields.showError('longitude')} />
                </div>
              </div>

              <div
                className={`manage-create-video${createFields.showError('video') ? ' has-field-error' : ''}`}
              >
                <p className="manage-create-section-label">فيديو اختياري</p>
                <label
                  className={`manage-upload-drop${createFile ? ' has-file' : ''}${busy ? ' is-disabled' : ''}${createFields.showError('video') ? ' is-invalid' : ''}`}
                  htmlFor="create-file"
                >
                  <input
                    id="create-file"
                    type="file"
                    accept="video/mp4,video/*,.mp4"
                    disabled={busy}
                    onChange={(e) => {
                      const next = e.target.files?.[0] ?? null
                      setCreateFile(next)
                      createFields.touch('video')
                      createFields.validateField('video', () =>
                        validateCreateOptionalVideo(next, createForm.videoUrl),
                      )
                    }}
                  />
                  <span className="manage-upload-drop-icon" aria-hidden>
                    <i className="fa-solid fa-film" />
                  </span>
                  <strong>
                    {createFile ? createFile.name : 'رفع ملف MP4'}
                  </strong>
                  <span>اختياري — يمكن الربط لاحقاً</span>
                </label>
                <div
                  className={`field${createFields.showError('video') ? ' is-invalid' : ''}`}
                >
                  <label htmlFor="create-video-url">أو رابط فيديو</label>
                  <input
                    id="create-video-url"
                    type="url"
                    className="input"
                    dir="ltr"
                    disabled={busy}
                    aria-invalid={Boolean(createFields.showError('video'))}
                    value={createForm.videoUrl}
                    onBlur={() =>
                      createFields.onBlur('video', () =>
                        validateCreateOptionalVideo(
                          createFile,
                          createForm.videoUrl,
                        ),
                      )
                    }
                    onChange={(e) => {
                      const videoUrl = e.target.value
                      setCreateForm((p) => ({ ...p, videoUrl }))
                      if (createFields.shouldShow('video')) {
                        createFields.validateField('video', () =>
                          validateCreateOptionalVideo(createFile, videoUrl),
                        )
                      }
                    }}
                    placeholder="https://example.com/mosque.mp4"
                  />
                  <FieldError message={createFields.showError('video')} />
                </div>
              </div>
            </div>

            <div className="manage-create-map-panel">
              <div className="manage-create-map-head">
                <div>
                  <h4>تحديد الموقع</h4>
                  <p>
                    {createForm.governorate
                      ? boundaryStatus === 'loading'
                        ? `جاري تحميل حدود ${createForm.governorate}…`
                        : boundaryChecking
                          ? 'جاري التحقق من موقع النقطة داخل حدود المحافظة…'
                          : `انقر داخل حدود ${createForm.governorate} أو اسحب العلامة`
                      : 'اختر المحافظة لعرض حدودها على الخريطة'}
                  </p>
                </div>
                <div className="manage-create-map-tools">
                  {createLat != null && createLng != null ? (
                    <span className="manage-create-coords" dir="ltr">
                      {createLat.toFixed(5)}, {createLng.toFixed(5)}
                    </span>
                  ) : (
                    <span className="manage-create-coords is-empty">
                      لم يُحدد بعد
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn btn-soft manage-create-map-expand"
                    onClick={() => setCreateMapExpanded(true)}
                  >
                    <i
                      className="fa-solid fa-up-right-and-down-left-from-center"
                      aria-hidden
                    />
                    ملء الشاشة
                  </button>
                </div>
              </div>
              <div className="manage-create-map-frame">
                {!createMapExpanded ? (
                  <LocationPickerMap
                    key="create-map-inline"
                    latitude={createLat}
                    longitude={createLng}
                    onPick={pickCreateLocation}
                    boundary={governorateBoundary}
                    boundaryKey={createForm.governorate}
                    canPick={canPickCreateLocation}
                  />
                ) : (
                  <div className="manage-create-map-placeholder">
                    الخريطة مفتوحة بملء الشاشة
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="manage-create-actions">
            <Button
              type="submit"
              disabled={
                busy ||
                !createFormValid ||
                boundaryChecking ||
                boundaryStatus !== 'ready' ||
                Boolean(boundaryError)
              }
            >
              <i className="fa-solid fa-floppy-disk" aria-hidden />
              {busy ? 'جاري الحفظ…' : 'حفظ المسجد على الطبقة'}
            </Button>
          </div>
        </form>
      )}

      {pendingDelete ? (
        <div
          className="manage-upload-backdrop"
          role="presentation"
          onClick={() => closeDeleteConfirm()}
        >
          <div
            className="manage-confirm surface-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-delete-title"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="manage-confirm-icon" aria-hidden>
              <i className="fa-solid fa-triangle-exclamation" />
            </span>
            <h3 id="manage-delete-title">هل أنت متأكد من الحذف؟</h3>
            <p>
              سيتم حذف «{pendingDelete.name}» نهائياً من طبقة ArcGIS ومن فهرس
              البحث
              {pendingDelete.hasVideo
                ? '، مع ملف الفيديو المرتبط إن وُجد في التخزين'
                : ''}
              . لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="manage-confirm-actions">
              <Button
                type="button"
                variant="muted"
                disabled={busy}
                onClick={() => closeDeleteConfirm()}
              >
                إلغاء
              </Button>
              <Button
                type="button"
                variant="danger"
                className="manage-confirm-delete"
                disabled={busy}
                onClick={() => void onConfirmDelete()}
              >
                {busy ? 'جاري الحذف…' : 'نعم، احذف'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {selected && tab === 'link' ? (
        <div
          className="manage-upload-backdrop"
          role="presentation"
          onClick={() => closeUpload()}
        >
          <form
            className="manage-upload-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-drawer-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void onLinkVideo(e)}
          >
            <div className="manage-upload-head">
              <span className="manage-upload-icon" aria-hidden>
                <i className="fa-solid fa-cloud-arrow-up" />
              </span>
              <div className="manage-upload-head-copy">
                <p className="manage-upload-kicker">
                  {selected.hasVideo ? 'استبدال التصوير الجوي' : 'ربط تصوير جوي'}
                </p>
                <h3 id="upload-drawer-title">
                  {selected.hasVideo
                    ? 'تغيير الفيديو'
                    : 'رفع وربط الفيديو'}
                </h3>
                <p className="manage-upload-mosque">{selected.name}</p>
              </div>
              <button
                type="button"
                className="manage-upload-close"
                aria-label="إغلاق"
                disabled={busy}
                onClick={() => closeUpload()}
              >
                <i className="fa-solid fa-xmark" aria-hidden />
              </button>
            </div>

            <div className="manage-upload-body">
              <label
                className={`manage-upload-drop${file ? ' has-file' : ''}${busy ? ' is-disabled' : ''}${linkFields.showError('videoFile') ? ' is-invalid' : ''}`}
                htmlFor="link-file"
              >
                <input
                  id="link-file"
                  type="file"
                  accept="video/mp4,video/*,.mp4"
                  disabled={busy}
                  onChange={(e) => {
                    const next = e.target.files?.[0] ?? null
                    setFile(next)
                    linkFields.touch('videoFile')
                    linkFields.validateField('videoFile', () =>
                      validateVideoFile(next),
                    )
                    if (linkFields.shouldShow('videoUrl')) {
                      linkFields.validateField('videoUrl', () =>
                        next ? null : validateVideoSource(null, videoUrl),
                      )
                    }
                  }}
                />
                <span className="manage-upload-drop-icon" aria-hidden>
                  <i className="fa-solid fa-film" />
                </span>
                <strong>
                  {file ? file.name : 'اختر ملف فيديو MP4'}
                </strong>
                <span>
                  {file
                    ? `${(file.size / (1024 * 1024)).toFixed(1)} ميجابايت — اضغط لاستبدال الملف`
                    : 'أو اسحب الملف هنا · يُفضَّل MP4'}
                </span>
              </label>
              <FieldError message={linkFields.showError('videoFile')} />

              <div className="manage-upload-divider" role="presentation">
                <span>أو</span>
              </div>

              <div
                className={`field${linkFields.showError('videoUrl') ? ' is-invalid' : ''}`}
              >
                <label htmlFor="link-url">رابط فيديو جاهز</label>
                <input
                  id="link-url"
                  type="url"
                  className="input"
                  disabled={busy}
                  aria-invalid={Boolean(linkFields.showError('videoUrl'))}
                  value={videoUrl}
                  onBlur={() =>
                    linkFields.onBlur('videoUrl', () =>
                      file ? null : validateVideoSource(null, videoUrl),
                    )
                  }
                  onChange={(e) => {
                    const nextUrl = e.target.value
                    setVideoUrl(nextUrl)
                    if (linkFields.shouldShow('videoUrl')) {
                      linkFields.validateField('videoUrl', () =>
                        file ? null : validateVideoSource(null, nextUrl),
                      )
                    }
                  }}
                  placeholder="https://example.com/mosque.mp4"
                  dir="ltr"
                />
                <FieldError message={linkFields.showError('videoUrl')} />
              </div>
            </div>

            <div className="manage-upload-actions">
              <Button
                type="button"
                variant="muted"
                disabled={busy}
                onClick={() => closeUpload()}
              >
                إلغاء
              </Button>
              <Button type="submit" disabled={busy || !linkFormValid}>
                <i
                  className={`fa-solid ${selected.hasVideo ? 'fa-arrows-rotate' : 'fa-link'}`}
                  aria-hidden
                />
                {busy
                  ? selected.hasVideo
                    ? 'جاري تغيير الفيديو…'
                    : 'جاري الرفع والربط…'
                  : selected.hasVideo
                    ? 'تغيير الفيديو'
                    : 'رفع وربط الفيديو'}
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {createMapExpanded && tab === 'create' ? (
        <div
          className="manage-create-map-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="تحديد موقع المسجد"
        >
          <div className="manage-create-map-overlay-bar">
            <div>
              <strong>تحديد الموقع على الخريطة</strong>
              <p>
                {createForm.governorate
                  ? `انقر داخل حدود ${createForm.governorate} أو اسحب العلامة`
                  : 'اختر المحافظة لعرض حدودها على الخريطة'}
              </p>
              {boundaryError || rejectedPickMessage ? (
                <p className="manage-create-map-boundary-error" role="alert">
                  {boundaryError || rejectedPickMessage}
                </p>
              ) : null}
            </div>
            <div className="manage-create-map-tools">
              {createLat != null && createLng != null ? (
                <span className="manage-create-coords" dir="ltr">
                  {createLat.toFixed(5)}, {createLng.toFixed(5)}
                </span>
              ) : null}
              <Button
                type="button"
                variant="muted"
                onClick={() => setCreateMapExpanded(false)}
              >
                <i className="fa-solid fa-compress" aria-hidden />
                إغلاق ملء الشاشة
              </Button>
            </div>
          </div>
          <div className="manage-create-map-overlay-frame">
            <LocationPickerMap
              key="create-map-expanded"
              latitude={createLat}
              longitude={createLng}
              onPick={pickCreateLocation}
              boundary={governorateBoundary}
              boundaryKey={createForm.governorate}
              canPick={canPickCreateLocation}
            />
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(toast)}
        title={toast?.title ?? ''}
        message={toast?.message ?? ''}
        onClose={() => setToast(null)}
      />
    </div>
  )
}

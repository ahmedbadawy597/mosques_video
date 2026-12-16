import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/common/Modal'
import { EmptyState } from '@/components/common/EmptyState'
import { getGovernorateCode } from '@/constants/governorates'
import { GovernorateSelect } from '@/components/ui/GovernorateSelect'
import { useVideos } from '@/app/providers/VideosProvider'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { isSpecified } from '@/utils/isSpecified'
import { toSafeHref } from '@/utils/safeUrl'
import {
  createMosque,
  deleteMosque,
  getMosqueIndexStats,
  linkMosqueVideo,
  searchMosques,
  syncMosqueIndex,
  uploadMosqueVideo,
} from '../services/mosquesApi'
import type { VideoRecord } from '../types'
import { LocationPickerMap } from './LocationPickerMap'
import './manage-mosques.css'

type ManageTab = 'link' | 'create'

const PAGE_SIZE = 40

interface Toast {
  title: string
  message: string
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

  const openUpload = (mosque: VideoRecord) => {
    setSelected(mosque)
    setVideoUrl('')
    setFile(null)
  }

  const closeUpload = (force = false) => {
    if (busy && !force) return
    setSelected(null)
    setVideoUrl('')
    setFile(null)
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
    const name = createForm.name.trim()
    const longitude = Number(createForm.longitude)
    const latitude = Number(createForm.latitude)
    if (!name || Number.isNaN(longitude) || Number.isNaN(latitude)) {
      setToast({
        title: 'بيانات ناقصة',
        message: 'الاسم وخط الطول وخط العرض مطلوبة.',
      })
      return
    }
    setBusy(true)
    try {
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
      setTab('link')
      await Promise.all([refreshList(), refreshStats(), reloadCatalog()])
    } catch (err) {
      setToast({
        title: 'فشل الإنشاء',
        message: err instanceof Error ? err.message : 'تعذر إنشاء المسجد',
      })
    } finally {
      setBusy(false)
    }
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

  const pickCreateLocation = (lat: number, lng: number) => {
    setCreateForm((p) => ({
      ...p,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
    }))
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
                            <span className="manage-sublink">{mosque.address}</span>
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
                  <Button
                    type="button"
                    variant="soft"
                    disabled={listLoading || page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <i className="fa-solid fa-arrow-right" aria-hidden />
                    السابق
                  </Button>
                  <span className="manage-pagination-meta">
                    صفحة {page} من {Math.max(1, Math.ceil(listTotal / PAGE_SIZE))}
                  </span>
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

          <div className="manage-create-layout">
            <div className="manage-create-fields">
              <div className="manage-edit-grid">
                <div className="field">
                  <label htmlFor="create-name">
                    اسم المسجد <span className="req">*</span>
                  </label>
                  <input
                    id="create-name"
                    required
                    className="input"
                    value={createForm.name}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, name: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="create-gov">المحافظة</label>
                  <GovernorateSelect
                    id="create-gov"
                    value={createForm.governorate}
                    emptyLabel="اختر المحافظة"
                    onChange={(value) =>
                      setCreateForm((p) => ({
                        ...p,
                        governorate: value,
                      }))
                    }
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
                <div className="field">
                  <label htmlFor="create-lat">
                    خط العرض <span className="req">*</span>
                  </label>
                  <input
                    id="create-lat"
                    required
                    className="input"
                    dir="ltr"
                    inputMode="decimal"
                    placeholder="30.04440"
                    value={createForm.latitude}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        latitude: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="create-lng">
                    خط الطول <span className="req">*</span>
                  </label>
                  <input
                    id="create-lng"
                    required
                    className="input"
                    dir="ltr"
                    inputMode="decimal"
                    placeholder="31.23570"
                    value={createForm.longitude}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        longitude: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="manage-create-video">
                <p className="manage-create-section-label">فيديو اختياري</p>
                <label
                  className={`manage-upload-drop${createFile ? ' has-file' : ''}${busy ? ' is-disabled' : ''}`}
                  htmlFor="create-file"
                >
                  <input
                    id="create-file"
                    type="file"
                    accept="video/mp4,video/*,.mp4"
                    disabled={busy}
                    onChange={(e) =>
                      setCreateFile(e.target.files?.[0] ?? null)
                    }
                  />
                  <span className="manage-upload-drop-icon" aria-hidden>
                    <i className="fa-solid fa-film" />
                  </span>
                  <strong>
                    {createFile ? createFile.name : 'رفع ملف MP4'}
                  </strong>
                  <span>اختياري — يمكن الربط لاحقاً</span>
                </label>
                <div className="field">
                  <label htmlFor="create-video-url">أو رابط فيديو</label>
                  <input
                    id="create-video-url"
                    type="url"
                    className="input"
                    dir="ltr"
                    disabled={busy}
                    value={createForm.videoUrl}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        videoUrl: e.target.value,
                      }))
                    }
                    placeholder="https://example.com/mosque.mp4"
                  />
                </div>
              </div>
            </div>

            <div className="manage-create-map-panel">
              <div className="manage-create-map-head">
                <div>
                  <h4>تحديد الموقع</h4>
                  <p>انقر على الخريطة أو اسحب العلامة</p>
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
            <Button type="submit" disabled={busy}>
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
                className={`manage-upload-drop${file ? ' has-file' : ''}${busy ? ' is-disabled' : ''}`}
                htmlFor="link-file"
              >
                <input
                  id="link-file"
                  type="file"
                  accept="video/mp4,video/*,.mp4"
                  disabled={busy}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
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

              <div className="manage-upload-divider" role="presentation">
                <span>أو</span>
              </div>

              <div className="field">
                <label htmlFor="link-url">رابط فيديو جاهز</label>
                <input
                  id="link-url"
                  type="url"
                  className="input"
                  disabled={busy}
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://example.com/mosque.mp4"
                  dir="ltr"
                />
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
              <Button type="submit" disabled={busy || (!file && !videoUrl.trim())}>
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
              <p>انقر أو اسحب العلامة — تُحدَّث الإحداثيات فوراً</p>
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

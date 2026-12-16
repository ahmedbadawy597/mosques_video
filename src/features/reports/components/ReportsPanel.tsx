import { useCallback, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { VideoPlayer } from '@/components/media/VideoPlayer'
import { GovernorateSelect } from '@/components/ui/GovernorateSelect'
import { LoadingState } from '@/components/common/LoadingState'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import {
  resolvePlayableVideoUrl,
  searchMosques,
} from '@/features/videos/services/mosquesApi'
import type { VideoRecord } from '@/features/videos/types'
import { downloadCsv, videosToCsv } from '@/features/videos/utils/csv'
import { computeVideoStats } from '@/features/videos/utils/stats'
import { toSafeHref } from '@/utils/safeUrl'
import { downloadReportPdf } from '../utils/exportReportPdf'
import { ReportDocument } from './ReportDocument'
import '../styles/reports.css'

/** Max signed-URL lifetime accepted by the API — keeps PDF links usable for a day. */
const PRINT_VIDEO_EXPIRES_IN = 86400

const PAGE_SIZE = 100

function formatArabicDate(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date)
  } catch {
    return date.toLocaleDateString('ar-EG')
  }
}

function stampFilename(prefix: string, ext: string): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${prefix}_${y}-${m}-${day}.${ext}`
}

async function fetchAllWithVideo(params: {
  q?: string
  governorate?: string
}): Promise<{ items: VideoRecord[]; total: number }> {
  const first = await searchMosques({
    q: params.q,
    governorate: params.governorate,
    hasVideo: true,
    page: 1,
    pageSize: PAGE_SIZE,
  })
  const total = first.meta.total
  const items = [...first.items]
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  for (let page = 2; page <= pages; page += 1) {
    const next = await searchMosques({
      q: params.q,
      governorate: params.governorate,
      hasVideo: true,
      page,
      pageSize: PAGE_SIZE,
    })
    items.push(...next.items)
  }

  return {
    items: items.filter((v) => Boolean(v.videoUrl)),
    total,
  }
}

export function ReportsPanel() {
  const [search, setSearch] = useState('')
  const [governorate, setGovernorate] = useState('')
  const debouncedSearch = useDebouncedValue(search, 320)

  const [rows, setRows] = useState<VideoRecord[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [playingVideo, setPlayingVideo] = useState<VideoRecord | null>(null)
  const [printVideoHrefs, setPrintVideoHrefs] = useState<Record<string, string>>(
    {},
  )
  const [printBusy, setPrintBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAllWithVideo({
        q: debouncedSearch.trim() || undefined,
        governorate: governorate || undefined,
      })
      setRows(result.items)
      setTotal(result.total)
    } catch (err) {
      setRows([])
      setTotal(0)
      setError(
        err instanceof Error ? err.message : 'تعذر تحميل سجلات التقرير',
      )
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, governorate])

  useEffect(() => {
    void load()
  }, [load])

  const stats = useMemo(() => computeVideoStats(rows), [rows])
  const generatedAt = useMemo(() => formatArabicDate(), [])
  const isEmpty = rows.length === 0
  const canExport = !loading && !isEmpty

  const hasActiveFilters = Boolean(search.trim() || governorate)

  const filterSummary = useMemo(() => {
    const parts = ['مساجد بفيديو فقط']
    if (governorate) parts.push(governorate)
    if (debouncedSearch.trim()) parts.push(`بحث: «${debouncedSearch.trim()}»`)
    return parts.join(' · ')
  }, [governorate, debouncedSearch])

  const onExport = () => {
    if (!canExport) return
    downloadCsv(
      stampFilename('awqaf_mosques_aerial_report', 'csv'),
      videosToCsv(rows),
    )
  }

  const preparePrintVideoLinks = async () => {
    const entries = await Promise.all(
      rows.map(async (row) => {
        try {
          const playable = await resolvePlayableVideoUrl(
            row.videoUrl,
            PRINT_VIDEO_EXPIRES_IN,
          )
          const href = toSafeHref(playable) || toSafeHref(row.videoUrl)
          return href ? ([row.id, href] as const) : null
        } catch {
          const href = toSafeHref(row.videoUrl)
          return href ? ([row.id, href] as const) : null
        }
      }),
    )
    const hrefs = Object.fromEntries(
      entries.filter(Boolean) as Array<[string, string]>,
    )
    flushSync(() => {
      setPrintVideoHrefs(hrefs)
    })
    return hrefs
  }

  const onPrint = async () => {
    if (!canExport || printBusy) return
    setPrintBusy(true)
    try {
      await preparePrintVideoLinks()
      window.print()
    } finally {
      setPrintBusy(false)
    }
  }

  /** Downloads a real PDF with clickable «فتح الفيديو» links in each row. */
  const onExportPdf = async () => {
    if (!canExport || printBusy) return
    setPrintBusy(true)
    setError(null)
    try {
      const hrefs = await preparePrintVideoLinks()
      await downloadReportPdf({
        filename: stampFilename('awqaf_mosques_aerial_report', 'pdf'),
        videos: rows,
        stats,
        generatedAt,
        filterSummary,
        videoHrefs: hrefs,
      })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'تعذر تصدير ملف PDF',
      )
    } finally {
      setPrintBusy(false)
    }
  }

  const onResetFilters = () => {
    setSearch('')
    setGovernorate('')
  }

  useEffect(() => {
    if (!previewOpen && !playingVideo) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (playingVideo) {
        setPlayingVideo(null)
        return
      }
      setPreviewOpen(false)
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [previewOpen, playingVideo])

  useEffect(() => {
    if (isEmpty && previewOpen) setPreviewOpen(false)
  }, [isEmpty, previewOpen])

  return (
    <div className="reports-page">
      <section className="surface-card reports-toolbar no-print">
        <div className="reports-toolbar-head">
          <div className="reports-toolbar-copy">
            <p className="reports-kicker">وزارة الأوقاف · التقارير</p>
            <h3>تقرير التصوير الجوي للمساجد</h3>
            <p>
              استعلام المساجد المرتبطة بفيديو فقط، ثم المعاينة أو الطباعة أو
              التصدير.
            </p>
          </div>

          <div className="reports-result-chip" aria-live="polite">
            <span className="reports-result-label">نتائج التقرير</span>
            <strong>
              {loading ? '…' : total}
              <small> مسجد بفيديو</small>
            </strong>
          </div>
        </div>

        <div className="reports-filters">
          <div className="reports-filter-row">
            <div className="reports-field">
              <label htmlFor="report-search">بحث باسم المسجد</label>
              <input
                id="report-search"
                className="input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="اكتب جزءاً من اسم المسجد…"
                autoComplete="off"
              />
            </div>
            <div className="reports-field">
              <label htmlFor="report-gov">المحافظة</label>
              <GovernorateSelect
                id="report-gov"
                value={governorate}
                onChange={setGovernorate}
                emptyLabel="جميع المحافظات"
              />
            </div>
            <div className="reports-field reports-scope-field">
              <label htmlFor="report-scope">نطاق التقرير</label>
              <div id="report-scope" className="reports-scope-pill">
                <i className="fa-solid fa-film" aria-hidden />
                مساجد لها فيديو فقط
              </div>
            </div>
            <div className="reports-filter-actions">
              <Button
                type="button"
                variant="muted"
                onClick={onResetFilters}
                disabled={!hasActiveFilters || loading}
              >
                <i className="fa-solid fa-rotate-left" aria-hidden />
                إعادة ضبط
              </Button>
            </div>
          </div>
        </div>

        <div className="reports-actions" role="group" aria-label="إجراءات التقرير">
          <p className="reports-actions-label">إجراءات التقرير</p>
          <div className="reports-actions-grid">
            <Button
              type="button"
              variant="gold"
              className="reports-action-btn"
              onClick={() => setPreviewOpen(true)}
              disabled={!canExport}
              title={isEmpty ? 'لا توجد نتائج للمعاينة' : undefined}
            >
              <i className="fa-solid fa-eye" aria-hidden />
              معاينة التقرير
            </Button>
            <Button
              type="button"
              variant="soft"
              className="reports-action-btn"
              onClick={() => void onPrint()}
              disabled={!canExport || printBusy}
              title={isEmpty ? 'لا توجد نتائج للطباعة' : undefined}
            >
              <i className="fa-solid fa-print" aria-hidden />
              {printBusy ? 'جاري التجهيز…' : 'طباعة التقرير'}
            </Button>
            <Button
              type="button"
              className="reports-action-btn"
              onClick={() => void onExportPdf()}
              disabled={!canExport || printBusy}
              title={
                isEmpty ? 'لا توجد نتائج للتصدير' : 'تحميل ملف PDF مباشرة'
              }
            >
              <i className="fa-solid fa-file-pdf" aria-hidden />
              {printBusy ? 'جاري تحميل PDF…' : 'تصدير PDF'}
            </Button>
            <Button
              type="button"
              className="reports-action-btn"
              onClick={onExport}
              disabled={!canExport}
              title={isEmpty ? 'لا توجد نتائج للتصدير' : undefined}
            >
              <i className="fa-solid fa-file-csv" aria-hidden />
              تصدير CSV
              {!loading && !isEmpty ? (
                <span className="reports-action-count">{rows.length}</span>
              ) : null}
            </Button>
          </div>
        </div>

        {error ? (
          <p className="reports-error" role="alert">
            <i className="fa-solid fa-circle-exclamation" aria-hidden />
            {error}
            <button type="button" className="reports-error-retry" onClick={() => void load()}>
              إعادة المحاولة
            </button>
          </p>
        ) : null}

        {!loading && isEmpty ? (
          <p className="reports-empty-hint" role="status">
            لا توجد مساجد بفيديو مطابقة للفلاتر الحالية — الطباعة وتصدير CSV
            معطّلان حتى تظهر نتائج.
          </p>
        ) : null}
      </section>

      {loading && rows.length === 0 ? (
        <LoadingState message="جاري تجهيز سجلات التقرير…" />
      ) : (
        <div className={previewOpen ? 'no-print' : undefined}>
          <ReportDocument
            videos={rows}
            stats={stats}
            generatedAt={generatedAt}
            filterSummary={filterSummary}
            onOpenVideo={setPlayingVideo}
            printVideoHrefs={printVideoHrefs}
          />
        </div>
      )}

      {previewOpen && canExport ? (
        <div
          className="report-preview-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-preview-title"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="report-preview-shell"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="report-preview-bar no-print">
              <div>
                <p className="reports-kicker">معاينة قبل الطباعة / التصدير</p>
                <h3 id="report-preview-title">معاينة التقرير الرسمي</h3>
              </div>
              <div className="report-preview-bar-actions">
                <Button
                  type="button"
                  variant="soft"
                  onClick={() => void onPrint()}
                  disabled={printBusy}
                >
                  <i className="fa-solid fa-print" aria-hidden />
                  {printBusy ? 'جاري التجهيز…' : 'طباعة'}
                </Button>
                <Button
                  type="button"
                  onClick={() => void onExportPdf()}
                  disabled={printBusy}
                  title="تحميل ملف PDF مباشرة"
                >
                  <i className="fa-solid fa-file-pdf" aria-hidden />
                  {printBusy ? 'جاري تحميل PDF…' : 'تصدير PDF'}
                </Button>
                <Button type="button" variant="soft" onClick={onExport}>
                  <i className="fa-solid fa-file-csv" aria-hidden />
                  تصدير CSV
                </Button>
                <Button
                  type="button"
                  variant="muted"
                  onClick={() => setPreviewOpen(false)}
                  aria-label="إغلاق المعاينة"
                >
                  <i className="fa-solid fa-xmark" aria-hidden />
                  إغلاق
                </Button>
              </div>
            </header>

            <div className="report-preview-stage">
              <div className="report-preview-paper">
                <ReportDocument
                  videos={rows}
                  stats={stats}
                  generatedAt={generatedAt}
                  filterSummary={filterSummary}
                  preview
                  onOpenVideo={setPlayingVideo}
                  printVideoHrefs={printVideoHrefs}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {playingVideo ? (
        <div
          className="report-video-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-video-title"
          onClick={() => setPlayingVideo(null)}
        >
          <div
            className="report-video-shell surface-card"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="report-video-bar">
              <div>
                <p className="reports-kicker">تشغيل الفيديو</p>
                <h3 id="report-video-title">{playingVideo.name}</h3>
              </div>
              <Button
                type="button"
                variant="muted"
                onClick={() => setPlayingVideo(null)}
                aria-label="إغلاق الفيديو"
              >
                <i className="fa-solid fa-xmark" aria-hidden />
                إغلاق
              </Button>
            </header>
            <VideoPlayer
              id={playingVideo.id}
              name={playingVideo.name}
              videoUrl={playingVideo.videoUrl}
              videoType={playingVideo.videoType}
              governorate={playingVideo.governorate}
              active
              showGovernorate={false}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

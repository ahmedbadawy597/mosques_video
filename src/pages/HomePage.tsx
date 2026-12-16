import { useEffect, useRef, useState } from 'react'
import { useVideos } from '@/app/providers/VideosProvider'
import { EmptyState } from '@/components/common/EmptyState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageBanner } from '@/components/layout/PageBanner'
import { Button } from '@/components/ui/Button'
import { HomeFilters } from '@/features/videos/components/HomeFilters'
import { StatsCards } from '@/features/videos/components/StatsCards'
import { VideoGrid } from '@/features/videos/components/VideoGrid'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import '@/features/videos/components/filters.css'
import '@/components/layout/page-banner.css'

export function HomePage() {
  const { videos, status, error, stats, meta, reload } = useVideos()
  const [search, setSearch] = useState('')
  const [governorate, setGovernorate] = useState('')
  const debouncedSearch = useDebouncedValue(search, 320)
  const skipInitialFilterFetch = useRef(true)

  useEffect(() => {
    if (skipInitialFilterFetch.current && !debouncedSearch && !governorate) {
      skipInitialFilterFetch.current = false
      return
    }
    skipInitialFilterFetch.current = false
    void reload({
      search: debouncedSearch,
      governorate,
      page: 1,
      pageSize: 100,
    })
  }, [debouncedSearch, governorate, reload])

  const total = meta?.total ?? videos.length
  const showBootstrap =
    (status === 'loading' || status === 'idle') && videos.length === 0
  const showError = status === 'error' && videos.length === 0

  return (
    <div className="home-page">
      <PageBanner />

      <div className="home-body">
        {showBootstrap ? (
          <LoadingState />
        ) : showError ? (
          <EmptyState
            icon="fa-triangle-exclamation"
            title="تعذر تحميل بيانات الفيديوهات"
            description={
              error ?? 'تحقق من تشغيل mosques_backend وأن المسار /v1 يعمل.'
            }
            action={
              <Button
                onClick={() =>
                  void reload({
                    search: debouncedSearch,
                    governorate,
                    pageSize: 100,
                  })
                }
              >
                <i className="fa-solid fa-rotate" aria-hidden />
                إعادة المحاولة
              </Button>
            }
          />
        ) : (
          <>
            <StatsCards stats={stats} />
            <HomeFilters
              search={search}
              governorate={governorate}
              onSearchChange={setSearch}
              onGovernorateChange={setGovernorate}
              count={videos.length}
              total={total}
            />
            <section
              className="home-videos-section"
              aria-label="قائمة الفيديوهات"
            >
              <div className="home-videos-head">
                <h3>
                  <i className="fa-solid fa-film" aria-hidden />
                  فيديوهات التصوير الجوي للمساجد
                </h3>
                <span className="home-videos-count">
                  {status === 'loading'
                    ? 'جاري التحديث…'
                    : `${videos.length} نتيجة`}
                </span>
              </div>
              {videos.length === 0 ? (
                <EmptyState
                  title="لا توجد فيديوهات"
                  description="لم يُربط أي فيديو بعد، أو لا توجد نتائج مطابقة للبحث."
                />
              ) : (
                <VideoGrid videos={videos} />
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}

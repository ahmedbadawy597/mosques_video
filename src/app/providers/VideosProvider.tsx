import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '@/app/providers/AuthProvider'
import {
  getMosqueIndexStats,
  listGovernorates,
  searchMosques,
} from '@/features/videos/services/mosquesApi'
import type {
  AsyncStatus,
  GovernorateCount,
  MosquesListMeta,
  VideoRecord,
  VideoStats,
} from '@/features/videos/types'
import { computeVideoStats } from '@/features/videos/utils/stats'

interface ReloadOptions {
  search?: string
  governorate?: string
  page?: number
  pageSize?: number
}

interface VideosContextValue {
  videos: VideoRecord[]
  status: AsyncStatus
  error: string | null
  meta: MosquesListMeta | null
  governorates: GovernorateCount[]
  stats: VideoStats
  reload: (opts?: ReloadOptions) => Promise<void>
}

const VideosContext = createContext<VideosContextValue | null>(null)

export function VideosProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, loading: authLoading } = useAuth()
  const [videos, setVideos] = useState<VideoRecord[]>([])
  const [meta, setMeta] = useState<MosquesListMeta | null>(null)
  const [governorates, setGovernorates] = useState<GovernorateCount[]>([])
  const [indexStats, setIndexStats] = useState<{
    withVideo: number
    total: number
  } | null>(null)
  const [status, setStatus] = useState<AsyncStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async (opts?: ReloadOptions) => {
    setStatus('loading')
    setError(null)
    try {
      const result = await searchMosques({
        q: opts?.search,
        governorate: opts?.governorate,
        hasVideo: true,
        page: opts?.page ?? 1,
        pageSize: opts?.pageSize ?? 100,
      })
      setVideos(result.items.filter((v) => Boolean(v.videoUrl)))
      setMeta(result.meta)
      setStatus('success')
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setStatus('error')
      setError(
        err instanceof Error
          ? err.message
          : 'تعذر تحميل فيديوهات المساجد من الخادم',
      )
    }
  }, [])

  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      setVideos([])
      setMeta(null)
      setGovernorates([])
      setIndexStats(null)
      setStatus('idle')
      setError(null)
      return
    }
    void reload()
    void listGovernorates()
      .then(setGovernorates)
      .catch(() => setGovernorates([]))
    void getMosqueIndexStats()
      .then((s) => setIndexStats({ withVideo: s.withVideo, total: s.total }))
      .catch(() => setIndexStats(null))
  }, [reload, isAuthenticated, authLoading])

  const pageStats = useMemo(() => computeVideoStats(videos), [videos])

  const stats = useMemo((): VideoStats => {
    if (indexStats) {
      return {
        totalVideos: indexStats.withVideo,
        uniqueMosques: indexStats.withVideo,
        uniqueGovernorates:
          governorates.filter((g) => g.count > 0).length ||
          pageStats.uniqueGovernorates,
      }
    }
    return {
      ...pageStats,
      totalVideos: meta?.total ?? pageStats.totalVideos,
      uniqueMosques: meta?.total ?? pageStats.uniqueMosques,
    }
  }, [indexStats, governorates, pageStats, meta])

  const value = useMemo(
    () => ({
      videos,
      status,
      error,
      meta,
      governorates,
      stats,
      reload,
    }),
    [videos, status, error, meta, governorates, stats, reload],
  )

  return (
    <VideosContext.Provider value={value}>{children}</VideosContext.Provider>
  )
}

export function useVideos(): VideosContextValue {
  const ctx = useContext(VideosContext)
  if (!ctx) throw new Error('useVideos must be used within VideosProvider')
  return ctx
}

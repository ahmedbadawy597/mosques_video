export type VideoType = 'mp4' | 'youtube' | 'vimeo' | 'hls' | 'iframe'

/** Mosque video card used across home / reports / manage. */
export interface VideoRecord {
  id: string
  objectId: number
  name: string
  governorate: string
  address: string
  date: string
  mapUrl: string
  videoUrl: string
  videoType: VideoType
  longitude: number | null
  latitude: number | null
  hasVideo: boolean
}

export interface GovernorateCount {
  name: string
  count: number
}

export interface MosquesListMeta {
  total: number
  page: number
  pageSize: number
  source?: string
  q?: string | null
  governorate?: string | null
  hasVideo?: boolean | null
}

export interface VideoFilters {
  search: string
  governorate: string
  date: string
}

export interface VideoStats {
  totalVideos: number
  uniqueGovernorates: number
  uniqueMosques: number
}

export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error'

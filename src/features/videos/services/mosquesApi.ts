import {
  apiDelete,
  apiGet,
  apiGetWithMeta,
  apiPatch,
  apiPost,
  apiUpload,
} from '@/lib/api/client'
import { APP_CONFIG } from '@/config/app'
import type {
  GovernorateCount,
  MosquesListMeta,
  VideoRecord,
} from '../types'

export interface MosqueSearchHit {
  objectId: number
  name: string
  governorate: string
  address: string
  hasVideo: boolean
  videoUrl: string | null
  longitude: number | null
  latitude: number | null
}

export interface SearchMosquesParams {
  q?: string
  governorate?: string
  hasVideo?: boolean
  page?: number
  pageSize?: number
}

export interface SearchMosquesResult {
  items: VideoRecord[]
  meta: MosquesListMeta
}

export interface UploadedVideo {
  storageKey: string
  url: string
  signedUrl?: string
  fileName: string
  mimeType: string
  sizeBytes: number
  expiresIn?: number
}

function mapUrlFromCoords(
  longitude: number | null,
  latitude: number | null,
): string {
  if (longitude == null || latitude == null) return APP_CONFIG.unspecified
  return `https://www.google.com/maps?q=${latitude},${longitude}&z=18`
}

export function mapMosqueHit(hit: MosqueSearchHit): VideoRecord {
  return {
    id: String(hit.objectId),
    objectId: hit.objectId,
    name: hit.name || APP_CONFIG.unspecified,
    governorate: hit.governorate || APP_CONFIG.unspecified,
    address: hit.address || '',
    date: APP_CONFIG.unspecified,
    mapUrl: mapUrlFromCoords(hit.longitude, hit.latitude),
    videoUrl: hit.videoUrl || '',
    videoType: 'mp4',
    longitude: hit.longitude,
    latitude: hit.latitude,
    hasVideo: Boolean(hit.hasVideo && hit.videoUrl),
  }
}

function buildQuery(params: SearchMosquesParams): string {
  const q = new URLSearchParams()
  if (params.q?.trim()) q.set('q', params.q.trim())
  if (params.governorate?.trim()) q.set('governorate', params.governorate.trim())
  if (params.hasVideo === true) q.set('hasVideo', 'true')
  if (params.hasVideo === false) q.set('hasVideo', 'false')
  q.set('page', String(params.page ?? 1))
  q.set('pageSize', String(params.pageSize ?? 20))
  const s = q.toString()
  return s ? `?${s}` : ''
}

/** Authenticated list/search against Postgres index. */
export async function searchMosques(
  params: SearchMosquesParams = {},
): Promise<SearchMosquesResult> {
  const { data, meta } = await apiGetWithMeta<MosqueSearchHit[]>(
    `/mosques/search${buildQuery(params)}`,
    true,
  )
  return {
    items: (data ?? []).map(mapMosqueHit),
    meta: (meta as MosquesListMeta | undefined) ?? {
      total: data?.length ?? 0,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
    },
  }
}

export async function findMosqueAtLocation(
  latitude: number,
  longitude: number,
  name?: string,
  governorate?: string,
  govCode?: number,
): Promise<MosqueSearchHit | null> {
  const qs = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
  })
  if (name?.trim()) qs.set('name', name.trim())
  if (governorate?.trim()) qs.set('governorate', governorate.trim())
  if (govCode != null) qs.set('govCode', String(govCode))
  try {
    const data = await apiGet<MosqueSearchHit | null>(
      `/mosques/at-location?${qs.toString()}`,
      true,
    )
    return data ?? null
  } catch (err) {
    if (!name?.trim() && !governorate?.trim() && govCode == null) throw err
    // An older backend rejects the extra parameters. Fall back to the
    // location-only lookup so the exact-location check still runs.
    qs.delete('name')
    qs.delete('governorate')
    qs.delete('govCode')
    const data = await apiGet<MosqueSearchHit | null>(
      `/mosques/at-location?${qs.toString()}`,
      true,
    )
    return data ?? null
  }
}

export async function listGovernorates(): Promise<GovernorateCount[]> {
  const data = await apiGet<GovernorateCount[]>('/mosques/governorates', true)
  return Array.isArray(data) ? data : []
}

export async function syncMosqueIndex(): Promise<{
  synced: number
  pages: number
  durationMs: number
}> {
  return apiPost('/mosques/index/sync', {}, true)
}

export async function getMosqueIndexStats(): Promise<{
  total: number
  withVideo: number
  withoutVideo: number
  syncRunning: boolean
}> {
  return apiGet('/mosques/index/stats', true)
}

export async function getMosque(objectId: number): Promise<VideoRecord> {
  const data = await apiGet<MosqueSearchHit & { videoUrl?: string | null }>(
    `/mosques/${objectId}`,
    true,
  )
  return mapFeatureToRecord({
    objectId: data.objectId,
    name: data.name,
    governorate: data.governorate ?? APP_CONFIG.unspecified,
    address: data.address ?? '',
    hasVideo: Boolean(data.videoUrl),
    videoUrl: data.videoUrl ?? null,
    longitude: data.longitude ?? null,
    latitude: data.latitude ?? null,
  })
}

export async function createMosque(body: {
  name: string
  governorate?: string
  govCode?: number
  address?: string
  longitude: number
  latitude: number
  videoUrl?: string
}): Promise<VideoRecord> {
  const data = await apiPost<MosqueSearchHit & { videoUrl?: string | null }>(
    '/mosques',
    body,
    true,
  )
  return mapMosqueHit({
    objectId: data.objectId,
    name: data.name,
    governorate: data.governorate ?? APP_CONFIG.unspecified,
    address: data.address ?? '',
    hasVideo: Boolean(data.videoUrl),
    videoUrl: data.videoUrl ?? null,
    longitude: data.longitude ?? null,
    latitude: data.latitude ?? null,
  })
}

function mapFeatureToRecord(
  data: MosqueSearchHit & { videoUrl?: string | null },
): VideoRecord {
  return mapMosqueHit({
    objectId: data.objectId,
    name: data.name,
    governorate: data.governorate ?? APP_CONFIG.unspecified,
    address: data.address ?? '',
    hasVideo: Boolean(data.videoUrl),
    videoUrl: data.videoUrl ?? null,
    longitude: data.longitude ?? null,
    latitude: data.latitude ?? null,
  })
}

export async function linkMosqueVideo(
  objectId: number,
  videoUrl: string,
): Promise<VideoRecord> {
  const data = await apiPatch<MosqueSearchHit & { videoUrl?: string | null }>(
    `/mosques/${objectId}/video`,
    { videoUrl },
    true,
  )
  return mapFeatureToRecord(data)
}

export async function updateMosque(
  objectId: number,
  body: {
    name?: string
    governorate?: string
    govCode?: number | null
    address?: string
    /** null / "" clears the linked video on the layer. */
    videoUrl?: string | null
  },
): Promise<VideoRecord> {
  const data = await apiPatch<MosqueSearchHit & { videoUrl?: string | null }>(
    `/mosques/${objectId}`,
    body,
    true,
  )
  return mapFeatureToRecord(data)
}

export async function deleteMosque(objectId: number): Promise<{
  deleted: boolean
  objectId: number
  name: string
  videoDeleted: boolean
}> {
  return apiDelete(`/mosques/${objectId}`, true)
}

export async function uploadMosqueVideo(
  file: File,
  prefix?: string,
): Promise<UploadedVideo> {
  const form = new FormData()
  form.append('file', file)
  if (prefix) form.append('prefix', prefix)
  return apiUpload<UploadedVideo>('/videos/upload', form, true)
}

const S3_HOST_HINTS = [
  's3.strategizeit.us',
  'awaf-mosques.strategizeit.us',
]

/** Private S3 objects need a signed URL for <video> playback. */
export function needsSignedPlayback(videoUrl: string): boolean {
  try {
    const host = new URL(videoUrl).hostname.toLowerCase()
    return S3_HOST_HINTS.some((h) => host === h || host.endsWith(`.${h}`))
  } catch {
    return false
  }
}

export async function resolvePlayableVideoUrl(
  videoUrl: string,
  /** Seconds until signed URL expiry (clamped server-side, max 86400). */
  expiresIn = 3600,
): Promise<string> {
  if (!videoUrl?.trim()) return videoUrl
  if (!needsSignedPlayback(videoUrl)) return videoUrl
  try {
    const qs = new URLSearchParams({
      url: videoUrl,
      expiresIn: String(expiresIn),
    })
    const data = await apiGet<{ signedUrl: string; expiresIn: number }>(
      `/videos/signed-url?${qs.toString()}`,
      true,
    )
    return data.signedUrl || videoUrl
  } catch {
    return videoUrl
  }
}

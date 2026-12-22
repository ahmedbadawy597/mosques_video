import type { Feature, GeoJsonObject } from 'geojson'
import { getGovernorateCode } from '@/constants/governorates'

/**
 * Governorate boundary layer "gov" on the geoportal.
 * Queries only read this layer.
 */
export const GOVERNORATE_BOUNDARY_LAYER_URL =
  'https://geoportal.strategizeit.us/server/rest/services/Transfers/FeatureServer/0'

export const OUTSIDE_GOVERNORATE_MESSAGE_SUFFIX =
  'اختر نقطة داخل حدود المحافظة.'

export function outsideGovernorateMessage(governorate: string): string {
  const name = governorate.trim() || 'المحافظة المحددة'
  return `الموقع المحدد خارج حدود ${name}. ${OUTSIDE_GOVERNORATE_MESSAGE_SUFFIX}`
}

export const BOUNDARY_UNAVAILABLE_MESSAGE =
  'تعذر التحقق من حدود المحافظة حاليًا. حاول مرة أخرى.'

export function governorateLayerCode(
  governorate: string | null | undefined,
): string | null {
  const code = getGovernorateCode(governorate)
  if (code == null) return null
  return String(code).padStart(2, '0')
}

const boundaryCache = new Map<string, Promise<Feature>>()

async function readJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    signal: signal ?? AbortSignal.timeout(20_000),
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(BOUNDARY_UNAVAILABLE_MESSAGE)
  }
  const data = (await response.json()) as { error?: unknown }
  if (data && typeof data === 'object' && data.error) {
    throw new Error(BOUNDARY_UNAVAILABLE_MESSAGE)
  }
  return data
}

export function loadGovernorateBoundary(
  governorate: string,
): Promise<Feature> {
  const code = governorateLayerCode(governorate)
  if (!code) {
    return Promise.reject(new Error('المحافظة المحددة غير معروفة.'))
  }

  const cached = boundaryCache.get(code)
  if (cached) return cached

  const params = new URLSearchParams({
    where: `gov_code='${code}'`,
    outFields: 'gov_code,gov_a_name',
    returnGeometry: 'true',
    outSR: '4326',
    // Simplify the outline for drawing. Containment uses the original geometry.
    maxAllowableOffset: '0.00005',
    geometryPrecision: '6',
    f: 'geojson',
  })

  const request = readJson(
    `${GOVERNORATE_BOUNDARY_LAYER_URL}/query?${params.toString()}`,
  )
    .then((data) => {
      const collection = data as {
        features?: Array<Feature & { geometry?: GeoJsonObject | null }>
      }
      const feature = collection.features?.find((item) => item.geometry)
      if (!feature) {
        throw new Error(BOUNDARY_UNAVAILABLE_MESSAGE)
      }
      return feature
    })
    .catch((err) => {
      boundaryCache.delete(code)
      throw err
    })

  boundaryCache.set(code, request)
  return request
}

/** True when the point lies inside the selected governorate, including its boundary. */
export async function isPointInsideGovernorate(
  governorate: string,
  latitude: number,
  longitude: number,
): Promise<boolean> {
  const code = governorateLayerCode(governorate)
  if (!code) {
    throw new Error('المحافظة المحددة غير معروفة.')
  }

  const params = new URLSearchParams({
    where: `gov_code='${code}'`,
    geometry: JSON.stringify({
      x: longitude,
      y: latitude,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    returnCountOnly: 'true',
    f: 'json',
  })

  const data = (await readJson(
    `${GOVERNORATE_BOUNDARY_LAYER_URL}/query?${params.toString()}`,
  )) as { count?: number }

  if (typeof data.count !== 'number') {
    throw new Error(BOUNDARY_UNAVAILABLE_MESSAGE)
  }
  return data.count > 0
}

export const DUPLICATE_MOSQUE_LOCATION_MESSAGE =
  'يوجد مسجد في نفس الموقع على الخريطة.'

/** ~1.1 meters; treats re-picked map points as the same location. */
export const SAME_LOCATION_EPSILON = 1e-5

export interface MosqueIdentity {
  name: string
  latitude: number | null
  longitude: number | null
}

export function normalizeMosqueName(value: string): string {
  return value
    .trim()
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

export function isSameMapLocation(
  latitude: number,
  longitude: number,
  otherLat: number | null | undefined,
  otherLng: number | null | undefined,
  epsilon = SAME_LOCATION_EPSILON,
): boolean {
  if (
    otherLat == null ||
    otherLng == null ||
    !Number.isFinite(otherLat) ||
    !Number.isFinite(otherLng)
  ) {
    return false
  }
  return (
    Math.abs(latitude - otherLat) <= epsilon &&
    Math.abs(longitude - otherLng) <= epsilon
  )
}

export function isDuplicateMosqueAtLocation(
  candidate: { latitude: number; longitude: number },
  existing: MosqueIdentity,
): boolean {
  return isSameMapLocation(
    candidate.latitude,
    candidate.longitude,
    existing.latitude,
    existing.longitude,
  )
}

export function findDuplicateMosqueAtLocation<T extends MosqueIdentity>(
  candidate: { latitude: number; longitude: number },
  existing: T[],
): T | null {
  return (
    existing.find((row) => isDuplicateMosqueAtLocation(candidate, row)) ?? null
  )
}

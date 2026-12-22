export const DUPLICATE_MOSQUE_LOCATION_MESSAGE =
  'يوجد مسجد في نفس الموقع على الخريطة.'

export const DUPLICATE_MOSQUE_NAME_LOCATION_MESSAGE =
  'يوجد مسجد بنفس الاسم في نفس الموقع على الخريطة.'

export function duplicateMosqueNameMessage(governorate?: string | null): string {
  const name = governorate?.trim()
  if (name && name !== 'غير محدد') {
    return `يوجد مسجد بنفس الاسم في ${name}. لا يمكن حفظ مسجد آخر بنفس الاسم في نفس المحافظة.`
  }
  return 'يوجد مسجد بنفس الاسم. لا يمكن حفظ مسجد آخر بنفس الاسم.'
}

/** ~1.1 meters; treats re-picked map points as the same location. */
export const SAME_LOCATION_EPSILON = 1e-5

/** Same mosque name within this distance is treated as the same mosque. */
export const SAME_NAME_NEARBY_METERS = 30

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

export function distanceMeters(
  latitude: number,
  longitude: number,
  otherLat: number,
  otherLng: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180
  const earthRadius = 6_371_000
  const dLat = toRad(otherLat - latitude)
  const dLng = toRad(otherLng - longitude)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(latitude)) *
      Math.cos(toRad(otherLat)) *
      Math.sin(dLng / 2) ** 2
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(a)))
}

export function isDuplicateMosqueAtLocation(
  candidate: { name?: string; latitude: number; longitude: number },
  existing: MosqueIdentity,
): boolean {
  if (
    isSameMapLocation(
      candidate.latitude,
      candidate.longitude,
      existing.latitude,
      existing.longitude,
    )
  ) {
    return true
  }

  const candidateName = normalizeMosqueName(candidate.name || '')
  const existingName = normalizeMosqueName(existing.name || '')
  if (
    !candidateName ||
    !existingName ||
    candidateName !== existingName ||
    existing.latitude == null ||
    existing.longitude == null ||
    !Number.isFinite(existing.latitude) ||
    !Number.isFinite(existing.longitude)
  ) {
    return false
  }

  return (
    distanceMeters(
      candidate.latitude,
      candidate.longitude,
      existing.latitude,
      existing.longitude,
    ) <= SAME_NAME_NEARBY_METERS
  )
}

export function findDuplicateMosqueAtLocation<T extends MosqueIdentity>(
  candidate: { name?: string; latitude: number; longitude: number },
  existing: T[],
): T | null {
  return (
    existing.find((row) => isDuplicateMosqueAtLocation(candidate, row)) ?? null
  )
}

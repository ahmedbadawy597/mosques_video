import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

interface MosqueMapProps {
  name: string
  latitude: number
  longitude: number
  className?: string
  objectId?: number
  address?: string | null
  governorate?: string | null
  hasVideo?: boolean
  /** Google Maps / directions URL for the popup action. */
  mapUrl?: string | null
  /** Open the layer-data popup when the map mounts. Default: closed. */
  openPopup?: boolean
}

/** Same look as ArcGIS Map Viewer Imagery Hybrid (common for the DRON layer). */
const ESRI_IMAGERY =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_HYBRID_REF =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'

const MOSQUE_ZOOM = 18

const markerIcon = L.divIcon({
  className: 'mosque-map-marker',
  html: `<span class="mosque-map-pin" aria-hidden="true"><i class="fa-solid fa-mosque"></i></span>`,
  iconSize: [44, 44],
  iconAnchor: [22, 40],
  popupAnchor: [0, -36],
})

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function googleMapsHref(
  latitude: number,
  longitude: number,
  mapUrl?: string | null,
): string {
  const external = (mapUrl || '').trim()
  if (external && /^https?:\/\//i.test(external)) return external
  return `https://www.google.com/maps?q=${latitude},${longitude}&z=18`
}

function buildPopupHtml(input: {
  name: string
  objectId?: number
  address?: string | null
  governorate?: string | null
  hasVideo?: boolean
  mapUrl?: string | null
  latitude: number
  longitude: number
}): string {
  const rows: string[] = []

  const push = (
    label: string,
    value: string | null | undefined,
    opts?: { ltr?: boolean; mono?: boolean },
  ) => {
    const text = (value || '').trim()
    if (!text) return
    const valueClass = opts?.mono
      ? 'mosque-map-popup-value is-mono'
      : 'mosque-map-popup-value'
    const dir = opts?.ltr ? 'ltr' : 'auto'
    rows.push(
      `<div class="mosque-map-popup-row">
        <span class="mosque-map-popup-label">${escapeHtml(label)}</span>
        <strong class="${valueClass}" dir="${dir}">${escapeHtml(text)}</strong>
      </div>`,
    )
  }

  push('المحافظة', input.governorate)
  push('العنوان', input.address)
  if (input.objectId != null && Number.isFinite(input.objectId)) {
    push('معرف الطبقة', String(input.objectId), { ltr: true, mono: true })
  }
  push(
    'خط العرض / خط الطول',
    `${input.latitude.toFixed(5)}, ${input.longitude.toFixed(5)}`,
    { ltr: true, mono: true },
  )

  const status =
    input.hasVideo == null
      ? ''
      : input.hasVideo
        ? `<span class="mosque-map-popup-badge is-ready">تصوير جوي مربوط</span>`
        : `<span class="mosque-map-popup-badge is-pending">بانتظار الربط</span>`

  const mapsHref = escapeHtml(
    googleMapsHref(input.latitude, input.longitude, input.mapUrl),
  )

  return `<div class="mosque-map-popup" dir="rtl" lang="ar">
    <div class="mosque-map-popup-head">
      <span class="mosque-map-popup-icon" aria-hidden="true"><i class="fa-solid fa-mosque"></i></span>
      <div class="mosque-map-popup-head-copy">
        <p class="mosque-map-popup-kicker">بيانات الطبقة</p>
        <p class="mosque-map-popup-title">${escapeHtml(input.name)}</p>
        ${status}
      </div>
    </div>
    <div class="mosque-map-popup-body">${rows.join('')}</div>
    <div class="mosque-map-popup-footer">
      <a class="mosque-map-popup-maps" href="${mapsHref}" target="_blank" rel="noopener noreferrer">
        <i class="fa-solid fa-diamond-turn-right" aria-hidden="true"></i>
        <span>فتح في خرائط جوجل</span>
      </a>
    </div>
  </div>`
}

export function MosqueMap({
  name,
  latitude,
  longitude,
  className = '',
  objectId,
  address,
  governorate,
  hasVideo,
  mapUrl,
  openPopup = false,
}: MosqueMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return

    const timers: number[] = []

    if (mapRef.current) {
      mapRef.current.remove()
      mapRef.current = null
    }

    // React Strict Mode remounts leave Leaflet's internal id on the node.
    el.replaceChildren()
    delete (el as HTMLElement & { _leaflet_id?: number })._leaflet_id

    const map = L.map(el, {
      scrollWheelZoom: false,
      zoomControl: true,
      attributionControl: false,
      maxZoom: 19,
    }).setView([latitude, longitude], MOSQUE_ZOOM)

    L.control
      .attribution({ prefix: false })
      .addAttribution(
        'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — World Imagery',
      )
      .addTo(map)

    L.tileLayer(ESRI_IMAGERY, {
      maxZoom: 19,
      attribution: '',
    }).addTo(map)

    L.tileLayer(ESRI_HYBRID_REF, {
      maxZoom: 19,
      opacity: 0.95,
      attribution: '',
    }).addTo(map)

    const marker = L.marker([latitude, longitude], { icon: markerIcon }).addTo(
      map,
    )

    marker.bindPopup(
      buildPopupHtml({
        name,
        objectId,
        address,
        governorate,
        hasVideo,
        mapUrl,
        latitude,
        longitude,
      }),
      {
        maxWidth: 360,
        minWidth: 260,
        className: 'mosque-map-popup-wrap',
        autoPan: true,
      },
    )

    if (openPopup) {
      timers.push(
        window.setTimeout(() => {
          marker.openPopup()
        }, 180),
      )
    }

    mapRef.current = map

    const refresh = () => {
      map.invalidateSize()
      map.setView([latitude, longitude], MOSQUE_ZOOM, { animate: false })
    }
    timers.push(window.setTimeout(refresh, 0))
    timers.push(window.setTimeout(refresh, 120))
    timers.push(window.setTimeout(refresh, 400))
    window.addEventListener('resize', refresh)

    return () => {
      window.removeEventListener('resize', refresh)
      for (const id of timers) window.clearTimeout(id)
      map.remove()
      mapRef.current = null
      el.replaceChildren()
      delete (el as HTMLElement & { _leaflet_id?: number })._leaflet_id
    }
  }, [
    name,
    latitude,
    longitude,
    objectId,
    address,
    governorate,
    hasVideo,
    mapUrl,
    openPopup,
  ])

  return (
    <div
      ref={containerRef}
      className={`mosque-map ${className}`.trim()}
      role="region"
      aria-label={`موقع ${name} على الخريطة`}
    />
  )
}

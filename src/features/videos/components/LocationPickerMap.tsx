import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

interface LocationPickerMapProps {
  latitude: number | null
  longitude: number | null
  onPick: (latitude: number, longitude: number) => void
  className?: string
}

const ESRI_IMAGERY =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_HYBRID_REF =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'

/** Egypt overview — Cairo-ish. */
const DEFAULT_CENTER: L.LatLngExpression = [26.8, 30.8]
const DEFAULT_ZOOM = 6
const PICKED_ZOOM = 16

const pickIcon = L.divIcon({
  className: 'mosque-map-marker',
  html: `<span class="mosque-map-pin" aria-hidden="true"><i class="fa-solid fa-location-dot"></i></span>`,
  iconSize: [44, 44],
  iconAnchor: [22, 40],
})

export function LocationPickerMap({
  latitude,
  longitude,
  onPick,
  className = '',
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const timers: number[] = []

    el.replaceChildren()
    delete (el as HTMLElement & { _leaflet_id?: number })._leaflet_id

    const hasPoint =
      latitude != null &&
      longitude != null &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)

    const map = L.map(el, {
      scrollWheelZoom: true,
      zoomControl: true,
      attributionControl: false,
      maxZoom: 19,
    }).setView(
      hasPoint ? [latitude!, longitude!] : DEFAULT_CENTER,
      hasPoint ? PICKED_ZOOM : DEFAULT_ZOOM,
    )

    L.control
      .attribution({ prefix: false })
      .addAttribution(
        'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — World Imagery',
      )
      .addTo(map)

    L.tileLayer(ESRI_IMAGERY, { maxZoom: 19, attribution: '' }).addTo(map)
    L.tileLayer(ESRI_HYBRID_REF, {
      maxZoom: 19,
      opacity: 0.95,
      attribution: '',
    }).addTo(map)

    if (hasPoint) {
      markerRef.current = L.marker([latitude!, longitude!], {
        icon: pickIcon,
        draggable: true,
      }).addTo(map)
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current?.getLatLng()
        if (pos) onPickRef.current(pos.lat, pos.lng)
      })
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng])
      } else {
        markerRef.current = L.marker([lat, lng], {
          icon: pickIcon,
          draggable: true,
        }).addTo(map)
        markerRef.current.on('dragend', () => {
          const pos = markerRef.current?.getLatLng()
          if (pos) onPickRef.current(pos.lat, pos.lng)
        })
      }
      onPickRef.current(lat, lng)
      map.setView([lat, lng], Math.max(map.getZoom(), PICKED_ZOOM - 1), {
        animate: true,
      })
    })

    mapRef.current = map

    const refresh = () => map.invalidateSize()
    timers.push(window.setTimeout(refresh, 0))
    timers.push(window.setTimeout(refresh, 150))
    timers.push(window.setTimeout(refresh, 400))
    window.addEventListener('resize', refresh)

    return () => {
      window.removeEventListener('resize', refresh)
      for (const id of timers) window.clearTimeout(id)
      markerRef.current = null
      map.remove()
      mapRef.current = null
      el.replaceChildren()
      delete (el as HTMLElement & { _leaflet_id?: number })._leaflet_id
    }
    // Mount once; position sync handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (
      latitude == null ||
      longitude == null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return
    }

    if (markerRef.current) {
      const cur = markerRef.current.getLatLng()
      if (
        Math.abs(cur.lat - latitude) > 1e-7 ||
        Math.abs(cur.lng - longitude) > 1e-7
      ) {
        markerRef.current.setLatLng([latitude, longitude])
      }
    } else {
      markerRef.current = L.marker([latitude, longitude], {
        icon: pickIcon,
        draggable: true,
      }).addTo(map)
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current?.getLatLng()
        if (pos) onPickRef.current(pos.lat, pos.lng)
      })
    }
  }, [latitude, longitude])

  return (
    <div
      ref={containerRef}
      className={`location-picker-map ${className}`.trim()}
      role="application"
      aria-label="اختر موقع المسجد على الخريطة"
    />
  )
}

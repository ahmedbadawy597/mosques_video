import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { Feature } from 'geojson'
import 'leaflet/dist/leaflet.css'

interface LocationPickerMapProps {
  latitude: number | null
  longitude: number | null
  onPick: (latitude: number, longitude: number) => void
  className?: string
  /** Selected governorate outline from the governorate boundary layer. */
  boundary?: Feature | null
  /** Changes when the selected governorate changes, so the map zooms to it. */
  boundaryKey?: string
  /**
   * Called before a clicked or dragged point is accepted.
   * Return false to keep the previous location.
   */
  canPick?: (latitude: number, longitude: number) => Promise<boolean>
  onPickRejected?: () => void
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

function attachDragHandler(
  marker: L.Marker,
  onDragEnd: (latitude: number, longitude: number) => void,
) {
  marker.on('dragstart', () => {
    const pos = marker.getLatLng()
    ;(marker as L.Marker & { _previousLatLng?: L.LatLng })._previousLatLng =
      L.latLng(pos.lat, pos.lng)
  })
  marker.on('dragend', () => {
    const pos = marker.getLatLng()
    onDragEnd(pos.lat, pos.lng)
  })
}

export function LocationPickerMap({
  latitude,
  longitude,
  onPick,
  className = '',
  boundary = null,
  boundaryKey = '',
  canPick,
  onPickRejected,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const boundaryLayerRef = useRef<L.LayerGroup | null>(null)
  const onPickRef = useRef(onPick)
  const canPickRef = useRef(canPick)
  const onPickRejectedRef = useRef(onPickRejected)
  const pickSequenceRef = useRef(0)
  const acceptedRef = useRef<L.LatLng | null>(
    latitude != null && longitude != null ? L.latLng(latitude, longitude) : null,
  )
  const previousBoundaryKeyRef = useRef(boundaryKey)
  onPickRef.current = onPick
  canPickRef.current = canPick
  onPickRejectedRef.current = onPickRejected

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

    map.createPane('governorateBoundary')
    const pane = map.getPane('governorateBoundary')
    if (pane) pane.style.zIndex = '350'

    const restoreMarker = () => {
      const marker = markerRef.current
      const previous = acceptedRef.current
      if (!marker) return
      if (previous) {
        marker.setLatLng(previous)
      } else {
        marker.remove()
        markerRef.current = null
      }
    }

    const acceptPoint = async (
      lat: number,
      lng: number,
      options: { fromDrag: boolean; zoomToPoint: boolean },
    ) => {
      const sequence = ++pickSequenceRef.current
      const checker = canPickRef.current
      if (checker) {
        let allowed = false
        try {
          allowed = await checker(lat, lng)
        } catch {
          allowed = false
        }
        if (sequence !== pickSequenceRef.current || mapRef.current !== map) return
        if (!allowed) {
          if (options.fromDrag) restoreMarker()
          else if (markerRef.current && acceptedRef.current) {
            markerRef.current.setLatLng(acceptedRef.current)
          } else if (markerRef.current && !acceptedRef.current) {
            markerRef.current.remove()
            markerRef.current = null
          }
          onPickRejectedRef.current?.()
          return
        }
      }

      if (!markerRef.current) {
        markerRef.current = L.marker([lat, lng], {
          icon: pickIcon,
          draggable: true,
        }).addTo(map)
        attachDragHandler(markerRef.current, (dragLat, dragLng) => {
          void acceptPoint(dragLat, dragLng, {
            fromDrag: true,
            zoomToPoint: false,
          })
        })
      } else {
        markerRef.current.setLatLng([lat, lng])
      }

      acceptedRef.current = L.latLng(lat, lng)
      onPickRef.current(lat, lng)
      if (options.zoomToPoint) {
        map.setView([lat, lng], Math.max(map.getZoom(), PICKED_ZOOM - 1), {
          animate: true,
        })
      }
    }

    if (hasPoint) {
      markerRef.current = L.marker([latitude!, longitude!], {
        icon: pickIcon,
        draggable: true,
      }).addTo(map)
      acceptedRef.current = L.latLng(latitude!, longitude!)
      attachDragHandler(markerRef.current, (dragLat, dragLng) => {
        void acceptPoint(dragLat, dragLng, {
          fromDrag: true,
          zoomToPoint: false,
        })
      })
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng
      void acceptPoint(lat, lng, { fromDrag: false, zoomToPoint: true })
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
      pickSequenceRef.current += 1
      markerRef.current = null
      boundaryLayerRef.current = null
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
      acceptedRef.current = null
      if (markerRef.current) {
        markerRef.current.remove()
        markerRef.current = null
      }
      return
    }

    acceptedRef.current = L.latLng(latitude, longitude)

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
      attachDragHandler(markerRef.current, (dragLat, dragLng) => {
        const marker = markerRef.current
        const previous =
          (marker as (L.Marker & { _previousLatLng?: L.LatLng }) | null)
            ?._previousLatLng ?? acceptedRef.current
        const sequence = ++pickSequenceRef.current
        void (async () => {
          const checker = canPickRef.current
          let allowed = true
          if (checker) {
            try {
              allowed = await checker(dragLat, dragLng)
            } catch {
              allowed = false
            }
          }
          if (sequence !== pickSequenceRef.current) return
          if (!allowed) {
            if (markerRef.current) {
              if (previous) markerRef.current.setLatLng(previous)
              else {
                markerRef.current.remove()
                markerRef.current = null
              }
            }
            onPickRejectedRef.current?.()
            return
          }
          acceptedRef.current = L.latLng(dragLat, dragLng)
          onPickRef.current(dragLat, dragLng)
        })()
      })
    }
  }, [latitude, longitude])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (boundaryLayerRef.current) {
      boundaryLayerRef.current.remove()
      boundaryLayerRef.current = null
    }

    if (!boundary) {
      if (!boundaryKey && previousBoundaryKeyRef.current) {
        map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true })
      }
      previousBoundaryKeyRef.current = boundaryKey
      return
    }
    previousBoundaryKeyRef.current = boundaryKey

    const group = L.layerGroup()
    L.geoJSON(boundary, {
      pane: 'governorateBoundary',
      interactive: false,
      style: {
        color: '#ffffff',
        weight: 7,
        opacity: 0.9,
        fill: false,
      },
    }).addTo(group)
    const outline = L.geoJSON(boundary, {
      pane: 'governorateBoundary',
      interactive: false,
      style: {
        color: '#f2c14e',
        weight: 3,
        opacity: 1,
        fillColor: '#0f8a6a',
        fillOpacity: 0.14,
      },
    })
    outline.addTo(group)
    group.addTo(map)
    boundaryLayerRef.current = group

    const bounds = outline.getBounds()
    if (!bounds.isValid()) return

    const fitToBoundary = () => {
      if (mapRef.current !== map || boundaryLayerRef.current !== group) return
      map.invalidateSize()
      map.fitBounds(bounds, {
        padding: [32, 32],
        animate: false,
        maxZoom: 13,
      })
    }

    fitToBoundary()
    const timers = [
      window.setTimeout(fitToBoundary, 150),
      window.setTimeout(fitToBoundary, 450),
    ]
    const observer = new ResizeObserver(() => {
      const size = map.getSize()
      if (size.x > 0 && size.y > 0) fitToBoundary()
    })
    observer.observe(map.getContainer())
    const stopObserving = window.setTimeout(() => observer.disconnect(), 1500)

    return () => {
      for (const id of timers) window.clearTimeout(id)
      window.clearTimeout(stopObserving)
      observer.disconnect()
    }
  }, [boundary, boundaryKey])

  return (
    <div
      ref={containerRef}
      className={`location-picker-map ${className}`.trim()}
      role="application"
      aria-label="اختر موقع المسجد على الخريطة"
    />
  )
}

import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed, Layers, MapPin, Navigation, Loader2, AlertCircle } from 'lucide-react'

const envLat = Number(import.meta.env.VITE_SCHOOL_LAT)
const envLng = Number(import.meta.env.VITE_SCHOOL_LNG)

// Koordinat resmi SMP Negeri 2 Kusan Hilir (Dapodik NPSN 30303623)
// Dapat diubah kapan saja lewat VITE_SCHOOL_LAT & VITE_SCHOOL_LNG di .env.local
export const SCHOOL_COORDS = {
  lat: Number.isFinite(envLat) && envLat !== 0 ? envLat : -3.609,
  lng: Number.isFinite(envLng) && envLng !== 0 ? envLng : 115.9203,
  name: 'SMP Negeri 2 Kusan Hilir',
}

export interface MapPickResult {
  lat: number
  lng: number
  distanceMeters: number
  formattedDistance: string
}

interface DomisiliMapPickerProps {
  initialCoords?: { lat: number; lng: number } | null
  onChange: (result: MapPickResult) => void
}

/** Hitung jarak lurus (Haversine) dalam meter */
export function calcDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c)
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} meter`
  const km = (meters / 1000).toFixed(2).replace('.', ',')
  return `${km} km (${meters.toLocaleString('id-ID')} m)`
}

function makePinIcon(bg: string, border: string, labelSvg: string) {
  return L.divIcon({
    className: '',
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    html: `
      <div style="position:relative;width:34px;height:42px;display:flex;flex-direction:column;align-items:center;">
        <div style="width:32px;height:32px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${bg};border:2.5px solid ${border};box-shadow:0 4px 12px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;">
          <div style="transform:rotate(45deg);display:flex;align-items:center;justify-content:center;">
            ${labelSvg}
          </div>
        </div>
      </div>
    `,
  })
}

const SCHOOL_ICON = makePinIcon(
  '#1a56db',
  '#ffffff',
  `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 22v-4a2 2 0 1 0-4 0v4"/><path d="m18 10 4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2"/><path d="M18 5v17"/><path d="m4 6 8-4 8 4"/><path d="M6 5v17"/><circle cx="12" cy="9" r="2"/></svg>`
)

const HOME_ICON = makePinIcon(
  '#dc2626',
  '#ffffff',
  `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`
)

export default function DomisiliMapPicker({ initialCoords, onChange }: DomisiliMapPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const homeMarkerRef = useRef<L.Marker | null>(null)
  const lineRef = useRef<L.Polyline | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)

  const [layerMode, setLayerMode] = useState<'street' | 'satellite'>('street')
  const [homePos, setHomePos] = useState<{ lat: number; lng: number } | null>(initialCoords ?? null)
  const [distanceMeters, setDistanceMeters] = useState<number | null>(() =>
    initialCoords
      ? calcDistanceMeters(SCHOOL_COORDS.lat, SCHOOL_COORDS.lng, initialCoords.lat, initialCoords.lng)
      : null
  )
  const [locating, setLocating] = useState(false)
  const [gpsError, setGpsError] = useState<string | null>(null)

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const placeHomePin = (lat: number, lng: number, fitView = false) => {
    const map = mapRef.current
    if (!map) return

    const meters = calcDistanceMeters(SCHOOL_COORDS.lat, SCHOOL_COORDS.lng, lat, lng)
    const formatted = formatDistance(meters)

    if (!homeMarkerRef.current) {
      const marker = L.marker([lat, lng], {
        icon: HOME_ICON,
        draggable: true,
      })
        .addTo(map)
        .bindTooltip('Lokasi Rumah', { direction: 'top', offset: [0, -34] })

      marker.on('dragend', () => {
        const pos = marker.getLatLng()
        placeHomePin(pos.lat, pos.lng, false)
      })
      homeMarkerRef.current = marker
    } else {
      homeMarkerRef.current.setLatLng([lat, lng])
    }

    if (!lineRef.current) {
      lineRef.current = L.polyline(
        [
          [SCHOOL_COORDS.lat, SCHOOL_COORDS.lng],
          [lat, lng],
        ],
        {
          color: '#1a56db',
          weight: 3,
          dashArray: '6, 6',
          opacity: 0.85,
        }
      ).addTo(map)
    } else {
      lineRef.current.setLatLngs([
        [SCHOOL_COORDS.lat, SCHOOL_COORDS.lng],
        [lat, lng],
      ])
    }

    if (fitView) {
      const bounds = L.latLngBounds(
        [SCHOOL_COORDS.lat, SCHOOL_COORDS.lng],
        [lat, lng]
      )
      map.fitBounds(bounds.pad(0.28), { maxZoom: 16 })
    }

    setHomePos({ lat, lng })
    setDistanceMeters(meters)
    onChangeRef.current({
      lat,
      lng,
      distanceMeters: meters,
      formattedDistance: formatted,
    })
  }

  // Inisialisasi Leaflet map sekali
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [SCHOOL_COORDS.lat, SCHOOL_COORDS.lng],
      zoom: 15,
      zoomControl: true,
      attributionControl: false,
    })
    mapRef.current = map

    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)
    tileLayerRef.current = osm

    // Marker sekolah yang di-lock (tidak bisa digeser)
    L.marker([SCHOOL_COORDS.lat, SCHOOL_COORDS.lng], {
      icon: SCHOOL_ICON,
      draggable: false,
    })
      .addTo(map)
      .bindTooltip(SCHOOL_COORDS.name, {
        permanent: true,
        direction: 'top',
        offset: [0, -36],
      })

    // Klik peta untuk meletakkan/memindahkan pin rumah
    map.on('click', (e: L.LeafletMouseEvent) => {
      setGpsError(null)
      placeHomePin(e.latlng.lat, e.latlng.lng, false)
    })

    if (initialCoords) {
      placeHomePin(initialCoords.lat, initialCoords.lng, true)
    }

    // Pastikan ukuran peta tepat setelah animasi transisi wizard selesai
    const t = setTimeout(() => map.invalidateSize(), 300)

    return () => {
      clearTimeout(t)
      map.remove()
      mapRef.current = null
      homeMarkerRef.current = null
      lineRef.current = null
      tileLayerRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Ganti layer Street / Satelit
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current)
    }

    const url =
      layerMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'

    tileLayerRef.current = L.tileLayer(url, { maxZoom: 19 }).addTo(map)
  }, [layerMode])

  function handleUseGps() {
    if (!navigator.geolocation) {
      setGpsError('Browser tidak mendukung GPS. Tap langsung posisi rumah Anda di peta.')
      return
    }
    setLocating(true)
    setGpsError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        placeHomePin(pos.coords.latitude, pos.coords.longitude, true)
      },
      () => {
        setLocating(false)
        setGpsError('Gagal mengambil lokasi GPS (izin ditolak/sinyal lemah). Tap langsung posisi rumah di peta.')
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  return (
    <div>
      {/* Action Bar di atas Peta */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: '9px 10px',
            borderRadius: 10,
            background: '#eff6ff',
            border: '1.5px solid #bfdbfe',
            color: '#1d4ed8',
            fontSize: '0.75rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {locating ? (
            <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} />
          ) : (
            <LocateFixed size={14} />
          )}
          {locating ? 'Mencari GPS...' : 'Gunakan Lokasi Saya'}
        </button>

        <button
          type="button"
          onClick={() => setLayerMode((m) => (m === 'street' ? 'satellite' : 'street'))}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            padding: '9px 12px',
            borderRadius: 10,
            background: '#fff',
            border: '1.5px solid var(--color-border)',
            color: 'var(--color-text)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Layers size={14} />
          {layerMode === 'street' ? 'Satelit' : 'Peta'}
        </button>
      </div>

      {gpsError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '7px 10px', marginBottom: 8 }}>
          <AlertCircle size={13} color="#dc2626" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.72rem', color: '#dc2626' }}>{gpsError}</span>
        </div>
      )}

      {/* Map Canvas */}
      <div
        style={{
          position: 'relative',
          borderRadius: 14,
          overflow: 'hidden',
          border: '1.5px solid var(--color-border)',
          marginBottom: 10,
        }}
      >
        <div ref={containerRef} style={{ width: '100%', height: 270, zIndex: 1 }} />

        {!homePos && (
          <div
            style={{
              position: 'absolute',
              bottom: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 400,
              background: 'rgba(15, 23, 42, 0.82)',
              color: '#fff',
              padding: '5px 12px',
              borderRadius: 99,
              fontSize: '0.7rem',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            Tap peta untuk menandai posisi rumah Anda
          </div>
        )}
      </div>

      {/* Ringkasan Koordinat & Jarak */}
      <div
        style={{
          background: homePos ? '#f0fdf4' : 'var(--color-bg-surface)',
          border: `1px solid ${homePos ? '#bbf7d0' : 'var(--color-border-light)'}`,
          borderRadius: 12,
          padding: '10px 12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Navigation size={15} color={homePos ? '#16a34a' : '#64748b'} />
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: homePos ? '#15803d' : 'var(--color-text-subtle)' }}>
              {homePos ? 'Jarak Terukur ke Sekolah' : 'Pin Sekolah Terkunci'}
            </span>
          </div>
          {distanceMeters !== null && (
            <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#15803d' }}>
              {formatDistance(distanceMeters)}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 5, fontSize: '0.68rem', color: 'var(--color-text-subtle)' }}>
          <MapPin size={11} />
          <span>
            {homePos
              ? `Rumah: ${homePos.lat.toFixed(5)}, ${homePos.lng.toFixed(5)} (pin merah bisa digeser)`
              : `${SCHOOL_COORDS.name} (${SCHOOL_COORDS.lat}, ${SCHOOL_COORDS.lng})`}
          </span>
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

import L from 'leaflet'
import { useEffect, useRef } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import type { RouteResponse } from '../api'
import type { Point } from '../types'

interface Props {
  points: Point[]
  route?: RouteResponse
  selected?: string
  priority: string[]
  fitKey: number
  onSelect: (id: string) => void
  onMapClick: (lat: number, lng: number) => void
}

const icon = (label: string, classes: string) =>
  L.divIcon({
    className: '',
    html: `<div class="marker ${classes}">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })

/** Bacağın ortasında gidiş yönünü gösteren ok. Açı, Web Mercator düzleminde hesaplanır. */
function arrow(from: L.LatLngTuple, to: L.LatLngTuple) {
  const a = L.CRS.EPSG3857.project(L.latLng(from))
  const b = L.CRS.EPSG3857.project(L.latLng(to))
  const degrees = (-Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return L.divIcon({
    className: '',
    html: `<div class="arrow" style="transform:rotate(${degrees}deg)">➤</div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  })
}

function Controller({ points, selected, fitKey, onMapClick }: Pick<Props, 'points' | 'selected' | 'fitKey' | 'onMapClick'>) {
  const map = useMap()
  const latest = useRef(points)
  latest.current = points

  useMapEvents({
    click: (e) => {
      const { lat, lng } = e.latlng.wrap()
      onMapClick(Number(lat.toFixed(6)), Number(lng.toFixed(6)))
    },
  })

  useEffect(() => {
    const all = latest.current.map((p) => [p.lat, p.lng] as L.LatLngTuple)
    // Animasyonsuz: sekme değişip harita kaldırılırsa süren animasyon Leaflet'i hataya düşürür.
    if (all.length > 0) map.fitBounds(L.latLngBounds(all), { padding: [40, 40], maxZoom: 15, animate: false })
  }, [map, fitKey])

  useEffect(() => {
    const point = latest.current.find((p) => p.id === selected)
    if (point) map.panTo([point.lat, point.lng])
  }, [map, selected])

  return null
}

export default function RouteMap(props: Props) {
  const { points, route, selected } = props
  const orders = new Map(route?.ordered_stops.map((s) => [s.id, s.order]))
  const base = points[0]
  const path: L.LatLngTuple[] =
    route && base
      ? [base, ...route.ordered_stops, base].map((p) => [p.lat, p.lng] as L.LatLngTuple)
      : []

  return (
    <MapContainer center={[41.015, 28.98]} zoom={11} doubleClickZoom={false} className="leaflet-root">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıda bulunanlar'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <Controller {...props} />
      {path.length > 0 && <Polyline positions={path} pathOptions={{ color: '#2563eb', weight: 4 }} />}
      {path.slice(1).map((to, i) => {
        const from = path[i]
        return (
          <Marker
            key={`${i}-${from}-${to}`}
            position={[(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]}
            icon={arrow(from, to)}
            interactive={false}
            keyboard={false}
          />
        )
      })}
      {points.map((point, index) => {
        const isBase = index === 0
        // Rota henüz hesaplanmadıysa öncelikli duraklar kendi sıra numarasını gösterir.
        const rank = props.priority.indexOf(point.id) + 1
        const label = isBase ? 'B' : String(orders.get(point.id) ?? (rank || ''))
        const classes = [
          isBase ? 'base' : rank ? 'priority' : '',
          point.id === selected ? 'selected' : '',
        ].join(' ')
        return (
          <Marker
            key={point.id}
            position={[point.lat, point.lng]}
            icon={icon(label, classes)}
            zIndexOffset={point.id === selected ? 2000 : isBase ? 1000 : 500}
            eventHandlers={{ click: () => props.onSelect(point.id) }}
          >
            {point.name && <Tooltip direction="top">{point.name}</Tooltip>}
          </Marker>
        )
      })}
    </MapContainer>
  )
}

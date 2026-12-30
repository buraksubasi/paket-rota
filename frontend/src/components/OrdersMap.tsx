import L from 'leaflet'
import { useEffect, useRef } from 'react'
import { MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { farDistanceKm, ineligibleReason } from '../orderPoints'
import { orderCode, type Order, type Store } from '../orders'

interface Props {
  orders: Order[]
  stores: Store[]
  selection: ReadonlySet<string>
  priority: string[]
  onToggle: (id: string) => void
}

const icon = (label: string, classes: string) =>
  L.divIcon({
    className: '',
    html: `<div class="marker ${classes}">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })

/** İlk konumlar geldiğinde yakınlaşır; yenilemelerde haritayı oynatmaz.
 * Animasyonsuz: sekme değişip harita kaldırılırsa süren animasyon Leaflet'i hataya düşürür. */
function Fit({ positions }: { positions: L.LatLngTuple[] }) {
  const map = useMap()
  const done = useRef(false)
  useEffect(() => {
    if (done.current || positions.length === 0) return
    map.fitBounds(L.latLngBounds(positions), { padding: [40, 40], maxZoom: 15, animate: false })
    done.current = true
  }, [map, positions])
  return null
}

export default function OrdersMap({ orders, stores, selection, priority, onToggle }: Props) {
  const located = orders.filter((o) => o.address?.lat != null && o.address.lng != null)
  const shops = stores.filter((s) => s.lat != null && s.lng != null)
  // Hatalı olabilecek uzak konumlar yakınlaştırmaya katılmaz; yoksa diğerleri üst üste biner.
  const near = located.filter((o) => farDistanceKm(o, stores) === null)
  const positions = [
    ...near.map((o) => [o.address!.lat!, o.address!.lng!] as L.LatLngTuple),
    ...(near.length ? shops.map((s) => [s.lat!, s.lng!] as L.LatLngTuple) : []),
  ]

  return (
    <MapContainer center={[41.015, 28.98]} zoom={11} className="leaflet-root">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıda bulunanlar'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <Fit positions={positions} />
      {shops.map((s) => (
        <Marker key={s.id} position={[s.lat!, s.lng!]} icon={icon('R', 'base')} interactive={false} />
      ))}
      {located.map((order) => {
        const reason = ineligibleReason(order)
        const picked = selection.has(order.id)
        const rank = priority.indexOf(order.id) + 1
        return (
          <Marker
            key={order.id}
            position={[order.address!.lat!, order.address!.lng!]}
            icon={icon(
              rank ? String(rank) : picked ? '✓' : '',
              reason ? 'off' : rank ? 'priority picked' : picked ? 'picked' : '',
            )}
            zIndexOffset={picked ? 1000 : 0}
            eventHandlers={{ click: () => !reason && onToggle(order.id) }}
          >
            <Tooltip direction="top">
              {orderCode(order)}
              {reason && ` · ${reason}`}
            </Tooltip>
          </Marker>
        )
      })}
    </MapContainer>
  )
}

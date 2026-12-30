import type { ReactNode } from 'react'
import type { RouteResponse } from '../api'
import { formatDistance } from '../format'
import type { Point } from '../types'

interface Props {
  route: RouteResponse
  points: Point[]
  selected?: string
  onSelect: (id: string) => void
  renderDetail: (id: string) => ReactNode
}

export default function RouteResult({ route, points, selected, onSelect, renderDetail }: Props) {
  const names = new Map(points.map((p) => [p.id, p.name]))
  const saving = route.input_order_distance_m - route.total_distance_m

  return (
    <section className="result">
      <h2>Teslimat sırası</h2>
      <p className="total">
        Toplam <strong>{formatDistance(route.total_distance_m)}</strong> (kuş uçuşu)
      </p>
      <p className="hint">
        {saving > 0
          ? `Girilen sıraya göre ${formatDistance(saving)} kazanç.`
          : saving === 0
            ? 'Girilen sıra zaten bu kadar kısa.'
            : `Girilen sıradan ${formatDistance(-saving)} uzun.`}{' '}
        Çizgiler sokakları izlemez.
      </p>
      <ol className="points">
        {route.ordered_stops.map((stop) => (
          <li
            key={stop.id}
            className={stop.id === selected ? 'selected' : ''}
            onClick={() => onSelect(stop.id)}
          >
            <span className="badge">{stop.order}</span>
            <span className="grow">{names.get(stop.id) || `${stop.lat}, ${stop.lng}`}</span>
            <small>{formatDistance(stop.leg_distance_m)}</small>
            {renderDetail(stop.id)}
          </li>
        ))}
        <li>
          <span className="badge base">B</span>
          <span className="grow">Base'e dönüş</span>
          <small>{formatDistance(route.return_leg_distance_m)}</small>
        </li>
      </ol>
      <div className="links">
        {route.google_maps_urls.map((url, i) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            Google Maps
            {route.google_maps_urls.length > 1 && ` (${i + 1}/${route.google_maps_urls.length})`}
          </a>
        ))}
      </div>
    </section>
  )
}

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { RouteResponse } from '../api'
import { formatDistance } from '../format'
import { movePriority, pinMoved } from '../priority'
import type { Point } from '../types'

interface Props {
  /** Güncel rota; öncelik veya noktalar değiştiyse yoktur */
  route?: RouteResponse
  /** Son hesaplanan rota; yenisi gelene kadar sırası listede kalır */
  previous?: RouteResponse
  loading: boolean
  points: Point[]
  priority: string[]
  selected?: string
  onSelect: (id: string) => void
  renderDetail: (id: string) => ReactNode
  wait: (id: string) => ReactNode
  onReorder: (priority: string[]) => void
  onPrioritize: (id: string) => void
  onUnprioritize: (id: string) => void
}

/**
 * Teslimat sırası: önce öncelikli duraklar, ardından optimize edilenler.
 * Sürükle-bırak için pointer olayları kullanılır: HTML5 sürükleme dokunmatik ekranda güvenilir değil.
 */
export default function RouteResult(props: Props) {
  const { route, previous, loading, points, priority, selected } = props
  // Sürüklerken sıra burada tutulur; yalnızca bırakınca üst bileşene yazılır.
  const [drag, setDrag] = useState<{ id: string; order: string[] }>()
  const list = useRef<HTMLOListElement>(null)
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])

  const byId = new Map(points.map((p) => [p.id, p]))
  const legs = new Map(route?.ordered_stops.map((s) => [s.id, s.leg_distance_m]))
  const rest = (route ?? previous)?.ordered_stops
    .map((s) => s.id)
    .filter((id) => byId.has(id) && !priority.includes(id))
  const order = [...priority, ...(rest ?? [])]
  const shown = drag?.order ?? order
  // Sürüklerken rozetler, bırakılınca oluşacak önceliği gösterir.
  const pinned = drag && drag.order !== order ? pinMoved(drag.order, priority, drag.id) : priority
  const label = (id: string) => {
    const point = byId.get(id)
    return point ? point.name || `${point.lat}, ${point.lng}` : ''
  }

  function start(event: PointerEvent, id: string) {
    if (event.button !== 0) return
    event.preventDefault()
    stop.current?.()
    let next = order
    setDrag({ id, order: next })

    const move = (e: globalThis.PointerEvent) => {
      // Hedef sıra: ortası imlecin üstünde kalan diğer durakların sayısı.
      const target = [...list.current!.querySelectorAll<HTMLElement>(':scope > li[data-id]')].filter((row) => {
        if (row.dataset.id === id) return false
        const box = row.getBoundingClientRect()
        return e.clientY > box.top + box.height / 2
      }).length
      const moved = movePriority(next, id, target)
      if (moved === next) return
      // Başladığı yere dönerse değişiklik sayılmaz.
      next = moved.every((x, i) => x === order[i]) ? order : moved
      setDrag({ id, order: next })
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', escape)
    }
    const cancel = () => {
      cleanup()
      setDrag(undefined)
    }
    const drop = () => {
      cancel()
      if (next !== order) props.onReorder(pinMoved(next, priority, id))
    }
    const escape = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && cancel()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', escape)
    stop.current = cleanup
  }

  /** Klavye ile sıralama: tutamaç seçiliyken yukarı/aşağı ok. */
  function key(event: KeyboardEvent, id: string, index: number) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = movePriority(order, id, index + step)
    if (next !== order) props.onReorder(pinMoved(next, priority, id))
  }

  const saving = route ? route.input_order_distance_m - route.total_distance_m : 0

  return (
    <section className="result">
      <h2>Teslimat sırası</h2>
      {route && (
        <p className="total">
          Toplam <strong>{formatDistance(route.total_distance_m)}</strong> (kuş uçuşu)
        </p>
      )}
      <p className="hint">
        {!route
          ? loading
            ? 'Rota hesaplanıyor…'
            : 'Güncel sıra ve mesafeler alınamadı.'
          : priority.length > 0
            ? `İlk ${priority.length} durak sizin sıranızla, kalanlar optimize edildi.`
            : saving > 0
              ? `Girilen sıraya göre ${formatDistance(saving)} kazanç.`
              : saving === 0
                ? 'Girilen sıra zaten bu kadar kısa.'
                : `Girilen sıradan ${formatDistance(-saving)} uzun.`}
        {route && ' Çizgiler sokakları izlemez.'}
      </p>
      {order.length > 1 && (
        <p className="hint">⠿ ile sürükleyin; bırakılan durak ve üstündekiler o sırada sabitlenir.</p>
      )}
      <ol className="points delivery" ref={list}>
        {shown.map((id, i) => (
          <li
            key={id}
            data-id={id}
            className={drag?.id === id ? 'dragging' : id === selected ? 'selected' : ''}
            onClick={() => props.onSelect(id)}
          >
            <button
              className="handle"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => start(e, id)}
              onKeyDown={(e) => key(e, id, i)}
              aria-label={`${label(id)}: ${i + 1}. sırada. Sürükleyin veya ok tuşlarıyla taşıyın`}
            >
              ⠿
            </button>
            <span className={pinned.includes(id) ? 'badge priority' : 'badge'}>{i + 1}</span>
            <span className="grow">
              {label(id)} {props.wait(id)}
            </span>
            {legs.has(id) && <small>{formatDistance(legs.get(id)!)}</small>}
            {priority.includes(id) ? (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  props.onUnprioritize(id)
                }}
                aria-label="Önceliği kaldır"
                title="Önceliği kaldır"
              >
                ✕
              </button>
            ) : (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  props.onPrioritize(id)
                }}
              >
                Öne al
              </button>
            )}
            {props.renderDetail(id)}
          </li>
        ))}
        {route && (
          <li>
            <span className="badge base">B</span>
            <span className="grow">Base'e dönüş</span>
            <small>{formatDistance(route.return_leg_distance_m)}</small>
          </li>
        )}
      </ol>
      {route && (
        <div className="links">
          {route.google_maps_urls.map((url, i) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              Google Maps
              {route.google_maps_urls.length > 1 && ` (${i + 1}/${route.google_maps_urls.length})`}
            </a>
          ))}
        </div>
      )}
    </section>
  )
}

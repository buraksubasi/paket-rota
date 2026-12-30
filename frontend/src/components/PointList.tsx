import type { ReactNode } from 'react'
import type { Point } from '../types'

interface Props {
  points: Point[]
  selected?: string
  /** .env ile sabitlenen base: düzenlenemez, silinemez */
  fixedBaseId?: string
  priority: string[]
  wait: (id: string) => ReactNode
  onPrioritize: (id: string) => void
  onUnprioritize: (id: string) => void
  onSelect: (id: string) => void
  onRename: (id: string, name: string) => void
  onRemove: (id: string) => void
  onMakeBase: (id: string) => void
  onClear: () => void
}

export default function PointList(props: Props) {
  const { points, selected } = props
  if (points.length === 0) return null

  return (
    <section>
      <div className="row">
        <h2>Noktalar ({points.length - 1} durak)</h2>
        <button onClick={props.onClear}>Tümünü temizle</button>
      </div>
      <ul className="points">
        {points.map((point, index) => (
          <li
            key={point.id}
            className={point.id === selected ? 'selected' : ''}
            onClick={() => props.onSelect(point.id)}
          >
            <span className={`badge ${index === 0 ? 'base' : props.priority.includes(point.id) ? 'priority' : ''}`}>
              {index === 0 ? 'B' : index}
            </span>
            <div className="grow">
              <input
                value={point.name}
                readOnly={point.id === props.fixedBaseId}
                maxLength={200}
                placeholder={index === 0 ? 'Base' : 'Ad'}
                aria-label="Nokta adı"
                onChange={(e) => props.onRename(point.id, e.target.value)}
              />
              <small>
                {point.lat.toFixed(6)}, {point.lng.toFixed(6)}
              </small>
              {props.wait(point.id)}
            </div>
            {index > 0 &&
              (props.priority.includes(point.id) ? (
                <button onClick={() => props.onUnprioritize(point.id)}>
                  {props.priority.indexOf(point.id) + 1}. öncelik ✕
                </button>
              ) : (
                <button onClick={() => props.onPrioritize(point.id)}>Öne al</button>
              ))}
            {index > 0 && !props.fixedBaseId && <button onClick={() => props.onMakeBase(point.id)}>Base yap</button>}
            {point.id !== props.fixedBaseId && (
              <button onClick={() => props.onRemove(point.id)} aria-label="Sil">
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

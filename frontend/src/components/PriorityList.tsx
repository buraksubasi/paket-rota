import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { movePriority } from '../priority'

interface Props {
  priority: string[]
  label: (id: string) => string
  wait: (id: string) => ReactNode
  onReorder: (priority: string[]) => void
  onRemove: (id: string) => void
}

/** Sürükle-bırak ile sıralama. Pointer olayları kullanılır: HTML5 sürükleme dokunmatik ekranda güvenilir değil. */
export default function PriorityList({ priority, label, wait, onReorder, onRemove }: Props) {
  // Sürüklerken sıra burada tutulur; yalnızca bırakınca üst bileşene yazılır.
  const [drag, setDrag] = useState<{ id: string; order: string[] }>()
  const list = useRef<HTMLOListElement>(null)
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])

  if (priority.length === 0) return null
  const shown = drag?.order ?? priority

  function start(event: PointerEvent, id: string) {
    if (event.button !== 0) return
    event.preventDefault()
    stop.current?.()
    let order = priority
    setDrag({ id, order })

    const move = (e: globalThis.PointerEvent) => {
      // Hedef sıra: ortası imlecin üstünde kalan diğer satırların sayısı.
      const target = [...list.current!.children].filter((row) => {
        if ((row as HTMLElement).dataset.id === id) return false
        const box = row.getBoundingClientRect()
        return e.clientY > box.top + box.height / 2
      }).length
      const next = movePriority(order, id, target)
      if (next === order) return
      order = next
      setDrag({ id, order })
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
      if (order !== priority) onReorder(order)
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
    const next = movePriority(priority, id, index + step)
    if (next !== priority) onReorder(next)
  }

  return (
    <section>
      <h2>Öncelikli duraklar</h2>
      {priority.length > 1 && <p className="hint">Sırayı değiştirmek için ⠿ tutamacından sürükleyin.</p>}
      <ol className="points priority-list" ref={list}>
        {shown.map((id, i) => (
          <li key={id} data-id={id} className={drag?.id === id ? 'dragging' : ''}>
            <button
              className="handle"
              onPointerDown={(e) => start(e, id)}
              onKeyDown={(e) => key(e, id, i)}
              aria-label={`${label(id)}: ${i + 1}. sırada. Sürükleyin veya ok tuşlarıyla taşıyın`}
            >
              ⠿
            </button>
            <span className="badge priority">{i + 1}</span>
            <span className="grow">
              {label(id)} {wait(id)}
            </span>
            <button onClick={() => onRemove(id)} aria-label="Önceliği kaldır">
              ✕
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

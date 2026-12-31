/** Öncelikli duraklar: sıralı kimlik listesi. İlk eleman ilk gidilecek durak. */
import type { Point } from './types'

/** Yalnızca mevcut durakları (base hariç) bırakır, tekrarları eler. */
export function activePriority(priority: string[], points: Point[]): string[] {
  const stops = new Set(points.slice(1).map((p) => p.id))
  return [...new Set(priority)].filter((id) => stops.has(id))
}

export const addPriority = (priority: string[], id: string) =>
  priority.includes(id) ? priority : [...priority, id]

export const removePriority = (priority: string[], id: string) => priority.filter((x) => x !== id)

/** `id`'yi `to` sırasına taşır. Değişiklik yoksa aynı diziyi döner. */
export function movePriority(priority: string[], id: string, to: number): string[] {
  const from = priority.indexOf(id)
  if (from < 0 || to < 0 || to >= priority.length || from === to) return priority
  const next = priority.filter((x) => x !== id)
  next.splice(to, 0, id)
  return next
}

/**
 * Teslimat listesinde `id` taşındıktan sonraki öncelik listesi. `order` taşıma sonrası sıradır ve
 * önceliklilerle başlar. Durağın bırakıldığı yerde kalması için üstündekiler de sabitlenir.
 */
export function pinMoved(order: string[], priority: string[], id: string): string[] {
  const count = priority.length + (priority.includes(id) ? 0 : 1)
  return order.slice(0, Math.max(order.indexOf(id) + 1, count))
}

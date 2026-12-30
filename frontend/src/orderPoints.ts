/** Siparişlerin rotaya aktarılma kuralları. */
import { orderCode, statusLabel, type Order, type Store } from './orders'
import { activePriority, addPriority } from './priority'
import { FIXED_BASE_ID, MAX_POINTS, MAX_STOPS, type Point } from './types'

export const FAR_KM = 20
const ROUTABLE = ['Created', 'Picking', 'Invoiced']
/** Deneme döneminde kapalı: her statüdeki sipariş seçilebilir. Canlı kullanımda true yapın. */
const CHECK_STATUS = false

/** Sipariş rotaya eklenemiyorsa nedeni, eklenebiliyorsa null. */
export function ineligibleReason(order: Order): string | null {
  if (order.delivery === 'pickup') return 'Gel-al'
  if (order.delivery === 'trendyol_courier') return 'Trendyol kuryesi'
  if (order.delivery !== 'own_courier') return 'Teslimat türü bilinmiyor'
  if (CHECK_STATUS && !ROUTABLE.includes(order.status)) return statusLabel(order.status)
  if (order.address?.lat == null || order.address.lng == null) return 'Konum yok'
  return null
}

/** Yenilemeden sonra kaybolan veya artık uygun olmayan siparişleri seçimden çıkarır. */
export function reconcileSelection(selected: ReadonlySet<string>, orders: Order[]) {
  const byId = new Map(orders.map((o) => [o.id, o]))
  const kept = new Set<string>()
  const dropped: string[] = []
  for (const id of selected) {
    const order = byId.get(id)
    if (order && ineligibleReason(order) === null) kept.add(id)
    else dropped.push(id)
  }
  return { selected: kept, dropped }
}

/** Sabit base'i başa koyar; eski başlangıç noktasını kaldırır. */
export function applyBase(points: Point[], base: Point): Point[] {
  const stops = points.filter(
    (p, i) =>
      p.id !== FIXED_BASE_ID &&
      !p.id.startsWith('store-') &&
      // Elle eklenen ilk nokta eski base'dir. Sipariş kimlikleri 64 karakterdir.
      !(i === 0 && p.id.length < 64),
  )
  return [base, ...stops].slice(0, MAX_POINTS)
}

export const storePointId = (id: number) => `store-${id}`

function storeOf(order: Order, stores: Store[]) {
  return stores.find((s) => s.id === order.store_id) ?? (stores.length === 1 ? stores[0] : undefined)
}

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((bLat - aLat) * rad) / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** Sipariş şubeden olağandışı uzaksa kuş uçuşu km (müşteri yanlış konum işaretlemiş olabilir). */
export function farDistanceKm(order: Order, stores: Store[]): number | null {
  const store = storeOf(order, stores)
  const { lat, lng } = order.address ?? {}
  if (store?.lat == null || store.lng == null || lat == null || lng == null) return null
  const km = distanceKm(store.lat, store.lng, lat, lng)
  return km > FAR_KM ? Math.round(km) : null
}

export type Transfer =
  | { ok: false; message: string }
  | {
      ok: true
      points: Point[]
      added: number
      /** Aktarma sonunda listeden silinecek mevcut nokta sayısı */
      discarded: number
      priority: string[]
    }

interface TransferInput {
  mode: 'replace' | 'append'
  current: Point[]
  selected: Order[]
  /** Rotadaki siparişlerin şubesini bulmak için bilinen tüm siparişler */
  orders: Order[]
  stores: Store[]
  /** .env ile sabitlenen başlangıç noktası; varsa şube konumundan önceliklidir */
  fixedBase?: Point
  currentPriority?: string[]
  /** Sipariş ekranında verilen öncelik sırası */
  newPriority?: string[]
}

export function planTransfer({
  mode,
  current,
  selected,
  orders,
  stores,
  fixedBase,
  currentPriority = [],
  newPriority = [],
}: TransferInput): Transfer {
  const fail = (message: string): Transfer => ({ ok: false, message })
  const eligible = selected.filter((o) => ineligibleReason(o) === null)
  if (eligible.length === 0) return fail('Rotaya eklenebilecek sipariş seçilmedi.')

  const byId = new Map(orders.map((o) => [o.id, o]))
  const routed = mode === 'append' ? current.flatMap((p) => byId.get(p.id) ?? []) : []
  if (new Set([...eligible, ...routed].map((o) => o.store_id)).size > 1) {
    return fail('Farklı şubelerin siparişleri aynı rotaya konamaz.')
  }

  const store = storeOf(eligible[0], stores)
  const storeBase: Point | undefined =
    store?.lat != null && store.lng != null
      ? { id: storePointId(store.id), lat: store.lat, lng: store.lng, name: store.name ?? 'Restoran' }
      : undefined
  // Bir sipariş asla başlangıç noktası sayılmaz.
  const currentBase = current[0] && !byId.has(current[0].id) ? current[0] : undefined
  const base =
    fixedBase ?? (mode === 'replace' ? (storeBase ?? currentBase) : (currentBase ?? storeBase))
  if (!base) {
    return fail(
      'Restoran konumu alınamadı. Rota sekmesinde listeyi temizleyip haritaya tıklayarak başlangıç noktasını ekleyin, sonra tekrar deneyin.',
    )
  }

  const kept = mode === 'append' ? current.filter((p) => p.id !== base.id) : []
  const present = new Set(kept.map((p) => p.id))
  const added = eligible
    .filter((o) => !present.has(o.id))
    .map((o) => ({ id: o.id, lat: o.address!.lat!, lng: o.address!.lng!, name: orderCode(o) }))
  const points = [base, ...kept, ...added]
  const before = mode === 'append' ? activePriority(currentPriority, current) : []
  const priority = activePriority(newPriority.reduce(addPriority, before), points)
  // Yeni durak yoksa bile rotadaki bir siparişe öncelik verilmiş olabilir.
  if (added.length === 0 && priority.length === before.length) {
    return fail('Seçilen siparişler zaten rotada.')
  }

  if (points.length > MAX_POINTS) {
    return fail(`En fazla ${MAX_STOPS} durak olabilir; hiçbir sipariş eklenmedi.`)
  }
  const next = new Set(points.map((p) => p.id))
  const discarded = current.filter((p) => !next.has(p.id)).length
  return { ok: true, points, added: added.length, discarded, priority }
}

import { describe, expect, it } from 'vitest'
import { applyBase, farDistanceKm, ineligibleReason, planTransfer, reconcileSelection } from './orderPoints'
import type { Order, Store } from './orders'
import type { Point } from './types'

const order = (id: string, changes: Partial<Order> = {}, lat = 41.01, lng = 29.01): Order => ({
  id,
  store_id: 1,
  code: id.toUpperCase(),
  order_number: '1',
  status: 'Created',
  delivery: 'own_courier',
  created_at: 0,
  customer_name: 'Ayşe Y',
  note: null,
  phone: '555',
  pin_code: null,
  address: { text: 'Gizli Sokak', detail: null, directions: null, district: null, neighborhood: null, lat, lng },
  payment: { type: 'PAY_WITH_CARD', on_delivery: null, meal_card: null },
  total: 100,
  delivery_fee: null,
  eta: null,
  app: null,
  is_test: false,
  cancel_reason: null,
  lines: [],
  ...changes,
})

const store: Store = { id: 1, name: 'Restoran', lat: 41, lng: 29 }
const manual: Point = { id: 'manual', lat: 40, lng: 28, name: 'Elle' }
const base: Point = { id: 'depo', lat: 40.5, lng: 28.5, name: 'Depo' }

const plan = (
  mode: 'replace' | 'append',
  current: Point[],
  selected: Order[],
  stores = [store],
  orders = selected,
) => planTransfer({ mode, current, selected, orders, stores })

const ok = (result: ReturnType<typeof plan>) => {
  if (!result.ok) throw new Error(result.message)
  return result
}

describe('ineligibleReason', () => {
  it.each([
    [{ delivery: 'trendyol_courier' }, 'Trendyol kuryesi'],
    [{ delivery: 'pickup' }, 'Gel-al'],
    [{ delivery: 'unknown' }, 'Teslimat türü bilinmiyor'],
    [{ address: null }, 'Konum yok'],
  ] as [Partial<Order>, string][])('%o -> %s', (changes, reason) => {
    expect(ineligibleReason(order('a', changes))).toBe(reason)
  })

  // Statü kontrolü deneme döneminde kapalı (CHECK_STATUS).
  it.each(['Created', 'Picking', 'Invoiced', 'Shipped', 'Delivered', 'Cancelled'])('%s uygundur', (status) => {
    expect(ineligibleReason(order('a', { status }))).toBeNull()
  })
})

describe('planTransfer', () => {
  it('restoranı base yapar, ada yalnızca sipariş kodu yazar', () => {
    const result = ok(plan('replace', [], [order('a'), order('b')]))
    expect(result.points.map((p) => p.id)).toEqual(['store-1', 'a', 'b'])
    expect(result.points[1].name).toBe('#A')
    expect(JSON.stringify(result.points)).not.toMatch(/Ayşe|Gizli|555/)
  })

  it('yeni rota eski noktaları siler ve kaç tane silineceğini bildirir', () => {
    expect(ok(plan('replace', [base, manual], [order('a')])).discarded).toBe(2)
    const first = ok(plan('replace', [], [order('a')])).points
    expect(ok(plan('replace', first, [order('a'), order('b')])).discarded).toBe(0)
  })

  it('mevcut rotaya eklerken base ve durakları korur, tekrar eklemez', () => {
    const a = order('a')
    const first = ok(plan('append', [base, manual], [a])).points
    expect(first.map((p) => p.id)).toEqual(['depo', 'manual', 'a'])
    const second = ok(plan('append', first, [a, order('b')]))
    expect(second.points.map((p) => p.id)).toEqual(['depo', 'manual', 'a', 'b'])
    expect(second.added).toBe(1)
    expect(plan('append', first, [a]).ok).toBe(false)
  })

  it('şube konumu yoksa mevcut base kullanılır, o da yoksa aktarmaz', () => {
    const noLocation = [{ ...store, lat: null, lng: null }]
    expect(ok(plan('replace', [base], [order('a')], noLocation)).points[0].id).toBe('depo')
    expect(plan('replace', [], [order('a')], noLocation).ok).toBe(false)
    expect(plan('replace', [], [order('a')], []).ok).toBe(false)
  })

  it('başa gelmiş bir siparişi base saymaz', () => {
    const a = order('a')
    const current = [{ id: 'a', lat: 41.01, lng: 29.01, name: '#A' }]
    const orders = [a, order('b')]
    const result = ok(plan('append', current, [orders[1]], [store], orders))
    expect(result.points.map((p) => p.id)).toEqual(['store-1', 'a', 'b'])
  })

  it('farklı şubeleri karıştırmaz', () => {
    const other = order('b', { store_id: 2 })
    expect(plan('replace', [], [order('a'), other]).ok).toBe(false)
    const current = ok(plan('replace', [], [order('a')])).points
    expect(plan('append', current, [other], [store], [order('a'), other]).ok).toBe(false)
  })

  it('200 durağı aşarsa hiçbirini eklemez', () => {
    const many = Array.from({ length: 201 }, (_, i) => order(`o${i}`))
    expect(plan('replace', [], many).ok).toBe(false)
    expect(ok(plan('replace', [], many.slice(0, 200))).points).toHaveLength(201)
  })
})

describe('sabit base', () => {
  const fixed: Point = { id: 'base', lat: 39, lng: 32, name: 'Sabit' }
  const stop = { ...manual, id: 'a'.repeat(64) }

  it('eski base yerine geçer, durakları korur', () => {
    expect(applyBase([base, manual], fixed)).toEqual([fixed, manual])
    expect(applyBase([stop, manual], fixed)).toEqual([fixed, stop, manual])
    expect(applyBase([{ ...fixed, lat: 1 }, manual], fixed)).toEqual([fixed, manual])
    expect(applyBase([], fixed)).toEqual([fixed])
  })

  it('aktarmada şube konumundan önceliklidir', () => {
    const result = planTransfer({
      mode: 'replace', current: [fixed], selected: [order('a')], orders: [], stores: [store], fixedBase: fixed,
    })
    expect(result.ok && result.points[0]).toEqual(fixed)
    expect(result.ok && result.discarded).toBe(0)
  })
})

describe('öncelik aktarımı', () => {
  const run = (
    mode: 'replace' | 'append',
    current: Point[],
    selected: Order[],
    currentPriority: string[],
    newPriority: string[],
  ) =>
    planTransfer({ mode, current, selected, orders: selected, stores: [store], currentPriority, newPriority })

  const [a, b, c] = [order('a'), order('b'), order('c')]
  const first = ok(plan('replace', [], [a, b])).points

  it('yeni rotada eski öncelikleri siler, verilen sırayı korur', () => {
    const result = run('replace', first, [a, b, c], ['a'], ['c', 'b'])
    expect(result.ok && result.priority).toEqual(['c', 'b'])
  })

  it('ekleme sırasında mevcutları korur, yenileri sona koyar', () => {
    const result = run('append', first, [c], ['b'], ['c'])
    expect(result.ok && result.priority).toEqual(['b', 'c'])
  })

  it('zaten rotadaki siparişe öncelik verilebilir', () => {
    const result = run('append', first, [a], [], ['a'])
    expect(result.ok && [result.added, result.priority]).toEqual([0, ['a']])
    expect(run('append', first, [a], ['a'], ['a']).ok).toBe(false)
  })
})

describe('reconcileSelection', () => {
  it('yenilemede seçimi korur, uygun olmayanı ve kaybolanı çıkarır', () => {
    const orders = [order('a'), order('b', { delivery: 'pickup' })]
    const result = reconcileSelection(new Set(['a', 'b', 'c']), orders)
    expect([...result.selected]).toEqual(['a'])
    expect(result.dropped).toEqual(['b', 'c'])
  })
})

describe('farDistanceKm', () => {
  it('yalnızca uzak konumu bildirir', () => {
    expect(farDistanceKm(order('a'), [store])).toBeNull()
    expect(farDistanceKm(order('a', {}, 36.98, 35.32), [store])).toBeGreaterThan(500)
  })
})

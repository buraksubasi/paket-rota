import { describe, expect, it } from 'vitest'
import { formatWait, sortByWaiting, waitingMinutes, type Order } from './orders'

const order = (id: string, created_at: number | null, status = 'Created') =>
  ({ id, created_at, status }) as Order

describe('bekleme süresi', () => {
  const now = 100 * 60_000

  it('dakikayı hesaplar, bitmiş siparişte göstermez', () => {
    expect(waitingMinutes(order('a', 58 * 60_000), now)).toBe(42)
    expect(waitingMinutes(order('a', now + 5000), now)).toBe(0)
    for (const status of ['Delivered', 'Cancelled', 'UnSupplied']) {
      expect(waitingMinutes(order('a', 0, status), now)).toBeNull()
    }
    expect(waitingMinutes(order('a', null), now)).toBeNull()
  })

  it('okunur biçimde yazar', () => {
    expect(formatWait(42)).toBe('42 dk')
    expect(formatWait(185)).toBe('3 sa 5 dk')
  })

  it('en çok bekleyeni başa, bitmişleri sona koyar', () => {
    const list = [order('yeni', 90), order('bitmis', 1, 'Delivered'), order('eski', 10)]
    expect(sortByWaiting(list).map((o) => o.id)).toEqual(['eski', 'yeni', 'bitmis'])
  })
})

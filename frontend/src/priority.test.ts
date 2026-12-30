import { describe, expect, it } from 'vitest'
import { activePriority, addPriority, movePriority, removePriority } from './priority'

const points = ['base', 'a', 'b', 'c'].map((id) => ({ id, lat: 0, lng: 0, name: id }))

describe('öncelik listesi', () => {
  it('base, silinmiş durak ve tekrarları eler', () => {
    expect(activePriority(['c', 'base', 'x', 'a', 'c'], points)).toEqual(['c', 'a'])
  })

  it('ekler, çıkarır', () => {
    expect(addPriority(['a'], 'b')).toEqual(['a', 'b'])
    expect(addPriority(['a', 'b'], 'a')).toEqual(['a', 'b'])
    expect(removePriority(['a', 'b'], 'a')).toEqual(['b'])
  })

  it('istenen sıraya taşır, geçersiz hedefte değiştirmez', () => {
    const list = ['a', 'b', 'c']
    expect(movePriority(list, 'c', 0)).toEqual(['c', 'a', 'b'])
    expect(movePriority(list, 'a', 2)).toEqual(['b', 'c', 'a'])
    expect(movePriority(list, 'b', 1)).toBe(list)
    expect(movePriority(list, 'a', -1)).toBe(list)
    expect(movePriority(list, 'a', 3)).toBe(list)
    expect(movePriority(list, 'x', 0)).toBe(list)
  })
})

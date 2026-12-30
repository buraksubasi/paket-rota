import { describe, expect, it } from 'vitest'
import { parsePoints } from './parsePoints'

describe('parsePoints', () => {
  it('adlı ve adsız satırları okur', () => {
    expect(parsePoints('41.0082, 28.9784\n41.0369,28.9850, Ali, Kat 3').points).toEqual([
      { lat: 41.0082, lng: 28.9784, name: '' },
      { lat: 41.0369, lng: 28.985, name: 'Ali, Kat 3' },
    ])
  })

  it('boş satırları atlar ve satır numarasını korur', () => {
    const { points, errors } = parsePoints('\n41.0, 29.0\r\n\r\nabc')
    expect(points).toHaveLength(1)
    expect(errors.map((e) => e.line)).toEqual([4])
  })

  it('boş metin boş sonuç verir', () => {
    expect(parsePoints('  \n ')).toEqual({ points: [], errors: [] })
  })

  it.each(['41.0', 'Taksim', '41.0 29.0', '41,0082, 28,9784', '41.0, 29.0x'])(
    'hatalı satır: %s',
    (line) => {
      const { points, errors } = parsePoints(line)
      expect(points).toHaveLength(0)
      expect(errors).toHaveLength(1)
    },
  )

  it('aralık dışı değerleri reddeder', () => {
    const { points, errors } = parsePoints('91.0, 29.0\n41.0, 181.0\n-90.0, -180.0')
    expect(points).toHaveLength(1)
    expect(errors.map((e) => e.line)).toEqual([1, 2])
  })
})

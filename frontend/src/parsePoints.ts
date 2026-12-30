export interface ParsedPoint {
  lat: number
  lng: number
  name: string
}

export interface ParseError {
  line: number
  message: string
}

// Ondalık nokta zorunlu: "41,0082, 28,9784" gibi virgüllü yazım yanlış koordinata dönüşmesin.
const LINE = /^\s*([+-]?\d+\.\d+)\s*,\s*([+-]?\d+\.\d+)\s*(?:,(.*))?$/

export function parsePoints(text: string): { points: ParsedPoint[]; errors: ParseError[] } {
  const points: ParsedPoint[] = []
  const errors: ParseError[] = []

  text.split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return
    const line = index + 1
    const match = LINE.exec(raw)
    if (!match) {
      errors.push({ line, message: 'Biçim "41.0082, 28.9784" veya "41.0082, 28.9784, Ad" olmalı' })
      return
    }
    const lat = Number(match[1])
    const lng = Number(match[2])
    const name = (match[3] ?? '').trim()
    if (Math.abs(lat) > 90) errors.push({ line, message: 'Enlem -90 ile 90 arasında olmalı' })
    else if (Math.abs(lng) > 180) errors.push({ line, message: 'Boylam -180 ile 180 arasında olmalı' })
    else if (name.length > 200) errors.push({ line, message: 'Ad en fazla 200 karakter olabilir' })
    else points.push({ lat, lng, name })
  })

  return { points, errors }
}

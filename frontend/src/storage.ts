import { MAX_POINTS, type Point } from './types'

const KEY = 'rota.points'

const isPoint = (p: any): p is Point =>
  typeof p?.id === 'string' &&
  typeof p.name === 'string' &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng)

export function loadPoints(): Point[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(data) ? data.filter(isPoint).slice(0, MAX_POINTS) : []
  } catch {
    return []
  }
}

export function savePoints(points: Point[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(points))
  } catch {
    // Depolama kapalıysa uygulama kayıtsız çalışmaya devam eder.
  }
}

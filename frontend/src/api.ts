import type { Point } from './types'

export interface OrderedStop {
  order: number
  id: string
  lat: number
  lng: number
  leg_distance_m: number
}

export interface RouteResponse {
  ordered_stops: OrderedStop[]
  return_leg_distance_m: number
  total_distance_m: number
  input_order_distance_m: number
  distance_type: string
  google_maps_urls: string[]
}

const UNREACHABLE = 'Sunucuya ulaşılamadı. Backend çalışıyor mu? Girdiğiniz noktalar korunuyor.'

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await fetch('/api/health', { signal: AbortSignal.timeout(90_000) })
    return response.ok
  } catch {
    return false
  }
}

/** İlk nokta base, kalanlar duraktır. */
export async function optimizeRoute(points: Point[]): Promise<RouteResponse> {
  const [base, ...stops] = points
  const clean = ({ lat, lng, name }: Point) => ({ lat, lng, name: name || null })

  let response: Response
  try {
    response = await fetch('/api/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base: clean(base),
        stops: stops.map((stop) => ({ id: stop.id, ...clean(stop) })),
      }),
      signal: AbortSignal.timeout(90_000),
    })
  } catch {
    throw new Error(UNREACHABLE)
  }

  if (response.status === 422) throw new Error('Girilen noktalar geçersiz. Koordinatları kontrol edin.')
  if ([502, 503, 504].includes(response.status)) throw new Error(UNREACHABLE)
  if (!response.ok) throw new Error(`Rota hesaplanamadı (hata ${response.status}).`)
  return response.json()
}

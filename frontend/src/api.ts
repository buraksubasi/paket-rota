import type { OrdersResponse, Store } from './orders'
import { FIXED_BASE_ID, type Point } from './types'

export interface OrderedStop {
  order: number
  id: string
  lat: number
  lng: number
  leg_distance_m: number
  priority?: boolean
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
export async function optimizeRoute(points: Point[], priority: string[] = []): Promise<RouteResponse> {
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
        priority_ids: priority,
      }),
      signal: AbortSignal.timeout(90_000),
    })
  } catch {
    throw new Error(UNREACHABLE)
  }

  if (response.status === 422) throw new Error('Girilen noktalar geçersiz. Koordinatları kontrol edin.')
  if ([502, 503, 504].includes(response.status)) throw new Error(UNREACHABLE)
  if (!response.ok) throw new Error(`Rota hesaplanamadı (hata ${response.status}).`)
  const route: RouteResponse = await response.json()
  // Eski backend `priority_ids` alanını sessizce yok sayar; sonucu doğrulamadan göstermeyiz.
  const applied = priority.every((id, i) => {
    const stop = route.ordered_stops[i]
    return stop?.id === id && stop.priority === true
  })
  if (!applied) {
    throw new Error('Sunucu önceliği uygulamadı. Backend güncel olmayabilir.')
  }
  return route
}

/** .env içindeki sabit başlangıç noktası; tanımlı değilse undefined. */
export async function fetchBase(): Promise<Point | undefined> {
  const { base } = await (await request('/api/config')).json()
  return base ? { id: FIXED_BASE_ID, ...base } : undefined
}

export class AuthError extends Error {}

async function request(url: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) })
  } catch {
    throw new Error('Sunucuya ulaşılamadı.')
  }
  if (response.ok) return response
  const body = await response.json().catch(() => null)
  const detail = typeof body?.detail === 'string' ? body.detail : undefined
  if (response.status === 401) throw new AuthError(detail ?? 'Oturum açın.')
  throw new Error(detail ?? `Sunucu hatası (${response.status}).`)
}

/** Tüm statüler istenir: rotadaki bir siparişin iptali de görülebilsin. */
export const fetchOrders = async (hours: number): Promise<OrdersResponse> =>
  (await request(`/api/orders?hours=${hours}&status=all`)).json()

export const fetchStores = async (): Promise<Store[]> => (await request('/api/stores')).json()

export const login = async (password: string): Promise<void> => {
  await request('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  })
}

export const logout = async (): Promise<void> => {
  await request('/api/logout', { method: 'POST' })
}

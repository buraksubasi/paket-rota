import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthError, fetchOrders, fetchStores, logout as apiLogout } from './api'
import type { Order, Store } from './orders'

const REFRESH_MS = 20_000

interface State {
  auth: 'checking' | 'login' | 'ok'
  orders: Order[]
  stores: Store[]
  updatedAt?: number
  truncated: boolean
  error?: string
  /** İlk yüklemeden sonra gelen, henüz açılmamış siparişler */
  fresh: ReadonlySet<string>
}

const EMPTY: State = {
  auth: 'checking',
  orders: [],
  stores: [],
  truncated: false,
  fresh: new Set(),
}

/** Siparişleri sekme görünürken düzenli yeniler. Veri yalnızca bellekte tutulur. */
export function useOrders() {
  const [hours, setHours] = useState(24)
  const [state, setState] = useState<State>(EMPTY)
  const [loading, setLoading] = useState(false)
  const seen = useRef<{ hours: number; ids: Set<string> }>(undefined)
  const storesLoaded = useRef(false)
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const sequence = ++latest.current
    setLoading(true)
    try {
      const data = await fetchOrders(hours)
      const stores = storesLoaded.current ? undefined : await fetchStores().catch(() => undefined)
      if (sequence !== latest.current) return // geç gelen eski yanıt
      if (stores) storesLoaded.current = true
      // Zaman aralığı değişince eski siparişler "yeni" sayılmasın.
      const known = seen.current?.hours === hours ? seen.current.ids : undefined
      const added = known ? data.orders.filter((o) => !known.has(o.id)).map((o) => o.id) : []
      seen.current = { hours, ids: new Set([...(known ?? []), ...data.orders.map((o) => o.id)]) }
      setState((s) => ({
        auth: 'ok',
        orders: data.orders,
        stores: stores ?? s.stores,
        updatedAt: data.fetched_at,
        truncated: data.truncated,
        fresh: new Set([...s.fresh, ...added]),
      }))
    } catch (e) {
      if (sequence !== latest.current) return
      if (e instanceof AuthError) {
        storesLoaded.current = false
        setState({ ...EMPTY, auth: 'login' })
      } else {
        // Eski liste ekranda kalır; hata mesajı güncel olmadığını söyler.
        setState((s) => ({ ...s, auth: s.auth === 'checking' ? 'ok' : s.auth, error: (e as Error).message }))
      }
    } finally {
      if (sequence === latest.current) setLoading(false)
    }
  }, [hours])

  const stopped = state.auth === 'login'
  useEffect(() => {
    if (stopped) return
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    void refresh()
    const timer = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refresh, stopped])

  return {
    ...state,
    hours,
    setHours,
    loading,
    refresh,
    loggedIn: () => setState({ ...EMPTY }),
    logout: async () => {
      await apiLogout()
      latest.current++
      storesLoaded.current = false
      seen.current = undefined
      setState({ ...EMPTY, auth: 'login' })
    },
    markSeen: (id: string) =>
      setState((s) => {
        if (!s.fresh.has(id)) return s
        const fresh = new Set(s.fresh)
        fresh.delete(id)
        return { ...s, fresh }
      }),
  }
}

import { useEffect, useRef, useState } from 'react'
import { checkHealth, fetchBase, optimizeRoute, type RouteResponse } from './api'
import OrderDetail from './components/OrderDetail'
import OrdersView from './components/OrdersView'
import PointInput from './components/PointInput'
import PointList from './components/PointList'
import PriorityList from './components/PriorityList'
import RouteMap from './components/RouteMap'
import RouteResult from './components/RouteResult'
import WaitTag from './components/WaitTag'
import { applyBase, planTransfer } from './orderPoints'
import { isCancelled, orderCode, type Order } from './orders'
import type { ParsedPoint } from './parsePoints'
import { activePriority, addPriority, removePriority } from './priority'
import { loadPoints, loadPriority, savePoints, savePriority } from './storage'
import { MAX_POINTS, type Point } from './types'
import { useOrders } from './useOrders'

const newId = () => Math.random().toString(36).slice(2, 10)
const keyOf = (points: Point[], priority: string[]) =>
  `${points.map((p) => `${p.id}:${p.lat},${p.lng}`).join('|')}#${priority.join('|')}`

export default function App() {
  const [points, setPoints] = useState<Point[]>(loadPoints)
  const [storedPriority, setPriority] = useState<string[]>(loadPriority)
  const [result, setResult] = useState<{ key: string; data: RouteResponse }>()
  const [error, setError] = useState<{ key: string; message: string }>()
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [fitKey, setFitKey] = useState(0)
  const [online, setOnline] = useState<boolean>()

  const [base, setBase] = useState<Point>()
  const [tab, setTab] = useState<'orders' | 'route'>('route')
  const [open, setOpen] = useState<string>()
  const orders = useOrders()
  const latest = useRef(0)

  useEffect(() => savePoints(points), [points])
  useEffect(() => savePriority(storedPriority), [storedPriority])
  // Silinen veya base yapılan durağın önceliği düşer; sonradan eklenince geri gelmez.
  useEffect(() => setPriority((current) => activePriority(current, points)), [points])
  useEffect(() => {
    void fetchBase()
      .then((fixed) => {
        if (!fixed) return
        setBase(fixed)
        setPoints((current) => applyBase(current, fixed))
        setFitKey((k) => k + 1)
      })
      .catch(() => {}) // alınamazsa base elle seçilir
  }, [])
  useEffect(() => void checkHealth().then(setOnline), [])

  const priority = activePriority(storedPriority, points)
  // Koordinat, sıra veya öncelik değişince anahtar değişir; eski rota ve hata kendiliğinden gizlenir.
  const key = keyOf(points, priority)
  const route = result?.key === key ? result.data : undefined
  const message = error?.key === key ? error.message : undefined

  const addPoints = (added: ParsedPoint[]) =>
    setPoints((current) =>
      [...current, ...added.map((p) => ({ ...p, id: newId() }))].slice(0, MAX_POINTS),
    )

  // Noktalar parametredir: aktarmadan hemen sonra state henüz eski listeyi tutar.
  async function calculate(target: Point[], targetPriority: string[]) {
    const sequence = ++latest.current
    const first = activePriority(targetPriority, target)
    const key = keyOf(target, first)
    setLoading(true)
    setError(undefined)
    try {
      const data = await optimizeRoute(target, first)
      if (sequence !== latest.current) return
      setResult({ key, data })
      setFitKey((k) => k + 1)
      setOnline(true)
    } catch (e) {
      if (sequence !== latest.current) return
      setError({ key, message: (e as Error).message })
      setOnline(await checkHealth())
    } finally {
      if (sequence === latest.current) setLoading(false)
    }
  }

  function transfer(mode: 'replace' | 'append', selectedOrders: Order[], newPriority: string[]) {
    const plan = planTransfer({
      mode,
      current: points,
      selected: selectedOrders,
      orders: orders.orders,
      stores: orders.stores,
      fixedBase: base,
      currentPriority: priority,
      newPriority,
    })
    if (!plan.ok) return plan.message
    if (plan.discarded > 0 && !confirm(`Mevcut ${plan.discarded} nokta silinecek. Devam edilsin mi?`)) {
      return false
    }
    setPoints(plan.points)
    setPriority(plan.priority)
    setSelected(undefined)
    setOpen(undefined)
    setTab('route')
    setFitKey((k) => k + 1)
    void calculate(plan.points, plan.priority)
    return true
  }

  const byId = new Map(orders.orders.map((o) => [o.id, o]))
  const routed = new Set(points.map((p) => p.id))
  const cancelled = points.flatMap((p) => {
    const order = byId.get(p.id)
    return order && isCancelled(order) ? [order] : []
  })
  const removePoint = (id: string) =>
    setPoints((current) => current.filter((p) => p.id !== id || p.id === base?.id))
  const wait = (id: string) => <WaitTag order={byId.get(id)} />
  const prioritize = (id: string) => setPriority((current) => addPriority(current, id))
  const unprioritize = (id: string) => setPriority((current) => removePriority(current, id))
  // Sabit base varken haritadaki "restoran" ve uzaklık hesabı da onu kullanır.
  const orderData = base
    ? { ...orders, stores: [{ id: 0, name: base.name, lat: base.lat, lng: base.lng }] }
    : orders

  return (
    <div className="app">
      <nav className="tabs">
        <button aria-current={tab === 'orders' ? 'page' : undefined} onClick={() => setTab('orders')}>
          Siparişler
          {orders.fresh.size > 0 && <span className="tag new">{orders.fresh.size} yeni</span>}
        </button>
        <button aria-current={tab === 'route' ? 'page' : undefined} onClick={() => setTab('route')}>
          Rota
          {cancelled.length > 0 && <span className="tag collect">İptal var</span>}
        </button>
      </nav>

      {tab === 'orders' && (
        <OrdersView
          data={orderData}
          routed={routed}
          hasRoute={points.length > (base ? 1 : 0)}
          onTransfer={transfer}
        />
      )}

      {/* Gizlenir ama kaldırılmaz: yapıştırılan taslak metin sekme değişince kaybolmasın. */}
      <div className="layout" hidden={tab !== 'route'}>
      <aside className="panel">
        <header>
          <h1>Paket Rota Planlayıcı</h1>
          {online !== undefined && (
            <span className={online ? 'status ok' : 'status down'}>
              {online ? 'Sunucu bağlı' : 'Sunucu yok'}
            </span>
          )}
        </header>

        <PointInput
          count={points.length}
          onAdd={(added) => {
            addPoints(added)
            setFitKey((k) => k + 1)
          }}
        />

        {cancelled.map((order) => (
          <p className="warning" role="alert" key={order.id}>
            {orderCode(order)} siparişi iptal edildi.{' '}
            <button onClick={() => removePoint(order.id)}>Rotadan çıkar</button>
          </p>
        ))}

        <PriorityList
          priority={priority}
          label={(id) => points.find((p) => p.id === id)?.name || 'Adsız durak'}
          wait={wait}
          onReorder={setPriority}
          onRemove={unprioritize}
        />

        <button
          className="primary"
          onClick={() => void calculate(points, priority)}
          disabled={loading || points.length < 2}
        >
          {loading ? 'Hesaplanıyor…' : 'Rotayı hesapla'}
        </button>
        {points.length < 2 && <p className="hint">En az 1 base ve 1 durak ekleyin.</p>}
        {message && (
          <p className="error" role="alert">
            {message}
          </p>
        )}

        {route && (
          <RouteResult
            route={route}
            points={points}
            selected={selected}
            wait={wait}
            onPrioritize={prioritize}
            onSelect={(id) => {
              setSelected(id)
              setOpen((current) => (current === id ? undefined : id))
            }}
            renderDetail={(id) => {
              const order = byId.get(id)
              return order && open === id ? <OrderDetail order={order} /> : null
            }}
          />
        )}

        <PointList
          points={points}
          fixedBaseId={base?.id}
          priority={priority}
          wait={wait}
          onPrioritize={prioritize}
          onUnprioritize={unprioritize}
          onRename={(id, name) =>
            setPoints((current) => current.map((p) => (p.id === id ? { ...p, name } : p)))
          }
          onRemove={removePoint}
          onMakeBase={(id) =>
            setPoints((current) => [
              ...current.filter((p) => p.id === id),
              ...current.filter((p) => p.id !== id),
            ])
          }
          onClear={() => {
            if (confirm('Tüm noktalar silinsin mi?')) setPoints(base ? [base] : [])
          }}
          selected={selected}
          onSelect={setSelected}
        />
      </aside>

      <main className="map">
        {tab === 'route' && (
          <RouteMap
            points={points}
            route={route}
            selected={selected}
            priority={priority}
            fitKey={fitKey}
            onSelect={setSelected}
            onMapClick={(lat, lng) => addPoints([{ lat, lng, name: '' }])}
          />
        )}
      </main>
      </div>
    </div>
  )
}

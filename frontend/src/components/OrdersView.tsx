import { useEffect, useRef, useState } from 'react'
import { ineligibleReason, reconcileSelection } from '../orderPoints'
import { ACTIVE_STATUSES, formatTime, orderCode, type Order } from '../orders'
import type { useOrders } from '../useOrders'
import LoginForm from './LoginForm'
import OrderList from './OrderList'
import OrdersMap from './OrdersMap'

interface Props {
  data: ReturnType<typeof useOrders>
  routed: ReadonlySet<string>
  hasRoute: boolean
  /** Aktarma yapıldıysa true döner. */
  onTransfer: (mode: 'replace' | 'append', selected: Order[]) => string | boolean
}

export default function OrdersView({ data, routed, hasRoute, onTransfer }: Props) {
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set())
  const [activeOnly, setActiveOnly] = useState(true)
  const [open, setOpen] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [error, setError] = useState<string>()
  const codes = useRef(new Map<string, string>())

  const { orders, auth, updatedAt } = data
  orders.forEach((o) => codes.current.set(o.id, orderCode(o)))

  useEffect(() => {
    if (!updatedAt) return
    const next = reconcileSelection(selection, orders)
    if (next.dropped.length === 0) return
    setSelection(next.selected)
    const names = next.dropped.map((id) => codes.current.get(id)).join(', ')
    setNotice(`Artık rotaya uygun olmadığı için seçimden çıkarıldı: ${names}`)
  }, [orders])

  if (auth !== 'ok') {
    return (
      <div className="center">
        {auth === 'login' ? <LoginForm onSuccess={data.loggedIn} /> : <p>Yükleniyor…</p>}
      </div>
    )
  }

  const visible = activeOnly ? orders.filter((o) => ACTIVE_STATUSES.includes(o.status)) : orders
  const eligible = visible.filter((o) => ineligibleReason(o) === null)
  const selected = orders.filter((o) => selection.has(o.id))

  function toggle(id: string) {
    setError(undefined)
    data.markSeen(id)
    setSelection((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  function select(list: Order[]) {
    setError(undefined)
    setSelection(new Set(list.map((o) => o.id)))
  }

  function transfer(mode: 'replace' | 'append') {
    const result = onTransfer(mode, selected)
    if (typeof result === 'string') setError(result)
    else if (result) select([])
  }

  return (
    <div className="layout">
      <aside className="panel">
        <div className="row">
          <label>
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
            />{' '}
            Yalnızca aktif
          </label>
          <select
            aria-label="Zaman aralığı"
            value={data.hours}
            onChange={(e) => data.setHours(Number(e.target.value))}
          >
            <option value={24}>Son 24 saat</option>
            <option value={72}>Son 3 gün</option>
            <option value={168}>Son 7 gün</option>
          </select>
          <button onClick={() => void data.refresh()} disabled={data.loading}>
            Yenile
          </button>
          <button onClick={() => void data.logout().catch((e) => setError(e.message))}>Çıkış</button>
        </div>

        <p className="hint">
          {updatedAt ? `Son güncelleme: ${formatTime(updatedAt)}` : 'Henüz sipariş alınamadı.'}
        </p>
        {data.error && (
          <p className="error" role="alert">
            {data.error}
            {updatedAt && ' Aşağıdaki liste güncel olmayabilir.'}
          </p>
        )}
        {data.truncated && (
          <p className="error">Sipariş sayısı çok fazla; liste eksik. Zaman aralığını daraltın.</p>
        )}
        {notice && (
          <p className="warning" role="status">
            {notice} <button onClick={() => setNotice(undefined)}>Tamam</button>
          </p>
        )}

        <div className="links">
          <button onClick={() => select(eligible.filter((o) => o.status === 'Invoiced'))}>
            Hazır olanları seç
          </button>
          <button onClick={() => select(eligible)}>Uygun olanların tümünü seç</button>
          <button onClick={() => select([])} disabled={selection.size === 0}>
            Seçimi temizle
          </button>
        </div>

        {updatedAt && visible.length === 0 && <p className="hint">Bu aralıkta sipariş yok.</p>}
        <OrderList
          orders={visible}
          stores={data.stores}
          selection={selection}
          routed={routed}
          fresh={data.fresh}
          open={open}
          onToggle={toggle}
          onOpen={(id) => {
            if (id) data.markSeen(id)
            setOpen(id)
          }}
        />

        {(selected.length > 0 || error) && (
          <div className="transfer">
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {selected.length > 0 && (
              <>
                <strong>{selected.length} sipariş seçildi</strong>
                <button className="primary" onClick={() => transfer('replace')}>
                  Rota oluştur
                </button>
                {hasRoute && <button onClick={() => transfer('append')}>Mevcut rotaya ekle</button>}
              </>
            )}
          </div>
        )}
      </aside>

      <main className="map">
        <OrdersMap
          orders={visible}
          stores={data.stores}
          selection={selection}
          onToggle={toggle}
        />
      </main>
    </div>
  )
}

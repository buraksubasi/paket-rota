import { farDistanceKm, ineligibleReason } from '../orderPoints'
import {
  deliveryLabel,
  formatMoney,
  formatTime,
  isOnDelivery,
  orderCode,
  statusLabel,
  type Order,
  type Store,
} from '../orders'
import OrderDetail from './OrderDetail'
import WaitTag from './WaitTag'

interface Props {
  orders: Order[]
  stores: Store[]
  selection: ReadonlySet<string>
  routed: ReadonlySet<string>
  fresh: ReadonlySet<string>
  open?: string
  priority: string[]
  onPriority: (id: string) => void
  onToggle: (id: string) => void
  onOpen: (id: string | undefined) => void
}

export default function OrderList(props: Props) {
  return (
    <ul className="orders">
      {props.orders.map((order) => {
        const reason = ineligibleReason(order)
        const far = reason ? null : farDistanceKm(order, props.stores)
        const open = props.open === order.id
        const rank = props.priority.indexOf(order.id) + 1
        return (
          <li key={order.id} className={props.fresh.has(order.id) ? 'fresh' : ''}>
            <div className="order-row">
              <input
                type="checkbox"
                aria-label={`${orderCode(order)} siparişini seç`}
                checked={props.selection.has(order.id)}
                disabled={reason !== null}
                onChange={() => props.onToggle(order.id)}
              />
              <button
                className="summary"
                aria-expanded={open}
                onClick={() => props.onOpen(open ? undefined : order.id)}
              >
                <span className="row">
                  <strong>{orderCode(order)}</strong>
                  <span>{formatTime(order.created_at)}</span>
                  <span className={`tag s-${order.status}`}>{statusLabel(order.status)}</span>
                </span>
                <span className="products">
                  {order.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')}
                </span>
                <span className="row">
                  <span>{deliveryLabel(order)}</span>
                  <strong>{formatMoney(order.total)}</strong>
                </span>
                <span className="tags">
                  <WaitTag order={order} />
                  {props.fresh.has(order.id) && <span className="tag new">Yeni geldi</span>}
                  {isOnDelivery(order) && <span className="tag collect">Kapıda ödeme</span>}
                  {order.is_test && <span className="tag">Test</span>}
                  {props.routed.has(order.id) && <span className="tag routed">Rotada</span>}
                  {reason && <span className="tag">Rotaya eklenemez: {reason}</span>}
                  {far !== null && (
                    <span className="tag collect">Uzak ({far} km): konumu kontrol et</span>
                  )}
                </span>
              </button>
              <button
                className={rank ? 'rank active' : 'rank'}
                disabled={reason !== null}
                aria-pressed={rank > 0}
                onClick={() => props.onPriority(order.id)}
              >
                {rank ? `${rank}.` : 'Öncelik'}
              </button>
            </div>
            {open && <OrderDetail order={order} />}
          </li>
        )
      })}
    </ul>
  )
}

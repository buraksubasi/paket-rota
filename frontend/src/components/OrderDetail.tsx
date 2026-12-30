import {
  formatMoney,
  isOnDelivery,
  paymentLabel,
  type Order,
  type OrderOption,
} from '../orders'

function Ingredients({ extras, removed }: { extras: string[]; removed: string[] }) {
  return (
    <>
      {removed.length > 0 && <div className="removed">Çıkar: {removed.join(', ')}</div>}
      {extras.length > 0 && <div className="extra">Ekle: {extras.join(', ')}</div>}
    </>
  )
}

function Options({ options }: { options: OrderOption[] }) {
  if (options.length === 0) return null
  return (
    <ul>
      {options.map((option, i) => (
        <li key={i}>
          {option.name}
          <Ingredients {...option} />
          <Options options={option.options} />
        </li>
      ))}
    </ul>
  )
}

export default function OrderDetail({ order }: { order: Order }) {
  const { address } = order
  return (
    <div className="detail" onClick={(e) => e.stopPropagation()}>
      {order.note && <p className="note">Müşteri notu: {order.note}</p>}
      <ul className="lines">
        {order.lines.map((line, i) => (
          <li key={i}>
            <strong>
              {line.quantity} × {line.name}
            </strong>
            {line.cancelled_quantity > 0 && (
              <span className="removed"> ({line.cancelled_quantity} adet iptal)</span>
            )}
            <Ingredients {...line} />
            <Options options={line.options} />
          </li>
        ))}
      </ul>
      {order.customer_name && <p>{order.customer_name}</p>}
      {address && (
        <p>
          {address.text}
          {address.detail && <><br />{address.detail}</>}
          {address.directions && <><br />Tarif: {address.directions}</>}
          {(address.neighborhood || address.district) && (
            <><br />{[address.neighborhood, address.district].filter(Boolean).join(', ')}</>
          )}
        </p>
      )}
      {order.phone && (
        <p>
          Telefon: <a href={`tel:${order.phone.replace(/[^\d+]/g, '')}`}>{order.phone}</a>
          {order.pin_code && <><br />Aradıktan sonra tuşlanacak kod: <strong>{order.pin_code}</strong></>}
        </p>
      )}
      <p className={isOnDelivery(order) ? 'collect' : ''}>
        {paymentLabel(order)} · <strong>{formatMoney(order.total)}</strong>
        {order.delivery_fee !== null && ` (teslimat ücreti: ${formatMoney(order.delivery_fee)})`}
      </p>
      {order.cancel_reason && <p className="removed">İptal nedeni: {order.cancel_reason}</p>}
      <p className="hint">
        Sipariş no: {order.order_number}
        {order.eta && ` · Tahmini süre: ${order.eta}`}
      </p>
    </div>
  )
}

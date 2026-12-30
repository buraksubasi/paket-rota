export interface OrderOption {
  name: string
  price: number | null
  options: OrderOption[]
  extras: string[]
  removed: string[]
}

export interface OrderLine {
  name: string
  quantity: number
  cancelled_quantity: number
  unit_price: number | null
  options: OrderOption[]
  extras: string[]
  removed: string[]
}

export interface Order {
  id: string
  store_id: number | null
  code: string | null
  order_number: string | null
  status: string
  delivery: 'own_courier' | 'trendyol_courier' | 'pickup' | 'unknown'
  created_at: number | null
  customer_name: string | null
  note: string | null
  phone: string | null
  pin_code: string | null
  address: {
    text: string | null
    detail: string | null
    directions: string | null
    district: string | null
    neighborhood: string | null
    lat: number | null
    lng: number | null
  } | null
  payment: { type: string | null; on_delivery: string | null; meal_card: string | null }
  total: number | null
  delivery_fee: number | null
  eta: string | null
  app: string | null
  is_test: boolean
  cancel_reason: string | null
  lines: OrderLine[]
}

export interface Store {
  id: number
  name: string | null
  lat: number | null
  lng: number | null
}

export interface OrdersResponse {
  fetched_at: number
  truncated: boolean
  orders: Order[]
}

const STATUS: Record<string, string> = {
  Created: 'Yeni',
  Picking: 'Hazırlanıyor',
  Invoiced: 'Hazır',
  Shipped: 'Yolda',
  Delivered: 'Teslim edildi',
  Cancelled: 'İptal',
  UnSupplied: 'İptal (restoran)',
}
const DELIVERY = {
  own_courier: 'Kendi kuryen',
  trendyol_courier: 'Trendyol kuryesi',
  pickup: 'Gel-al',
  unknown: 'Teslimat türü bilinmiyor',
}
const ON_DELIVERY: Record<string, string> = { CASH: 'Nakit', CARD: 'Kredi kartı' }

export const ACTIVE_STATUSES = ['Created', 'Picking', 'Invoiced', 'Shipped']
export const isCancelled = (order: Order) => ['Cancelled', 'UnSupplied'].includes(order.status)
export const statusLabel = (status: string) => STATUS[status] ?? status
export const deliveryLabel = (order: Order) => DELIVERY[order.delivery] ?? order.delivery
export const orderCode = (order: Order) =>
  `#${order.code ?? order.order_number ?? order.id.slice(0, 6)}`

export const formatMoney = (amount: number | null) =>
  amount === null
    ? '-'
    : `${amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`

export const formatTime = (ms: number | null) =>
  ms === null
    ? ''
    : new Date(ms).toLocaleString('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })

export const isOnDelivery = (order: Order) => order.payment.type === 'PAY_WITH_ON_DELIVERY'

export function paymentLabel({ payment }: Order): string {
  if (payment.type === 'PAY_WITH_ON_DELIVERY') {
    const kind = payment.on_delivery
    return `Kapıda ödeme${kind ? `: ${ON_DELIVERY[kind] ?? kind}` : ''}`
  }
  if (payment.meal_card) return `Yemek kartı (online): ${payment.meal_card}`
  if (payment.type === 'PAY_WITH_CARD') return 'Online ödendi'
  return payment.type ?? 'Ödeme bilgisi yok'
}

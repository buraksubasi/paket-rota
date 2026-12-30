import { formatWait, LONG_WAIT_MIN, waitingMinutes, type Order } from '../orders'

export default function WaitTag({ order }: { order?: Order }) {
  const minutes = order ? waitingMinutes(order) : null
  if (minutes === null) return null
  return (
    <span className={minutes >= LONG_WAIT_MIN ? 'tag long' : 'tag'}>{formatWait(minutes)} bekliyor</span>
  )
}

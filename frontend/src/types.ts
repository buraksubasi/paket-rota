export interface Point {
  id: string
  lat: number
  lng: number
  name: string
}

export const FIXED_BASE_ID = 'base'
export const MAX_STOPS = 200
/** Base + en fazla durak sayısı */
export const MAX_POINTS = MAX_STOPS + 1

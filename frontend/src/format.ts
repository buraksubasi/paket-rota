export const formatDistance = (meters: number) =>
  meters < 1000
    ? `${meters} m`
    : `${(meters / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km`

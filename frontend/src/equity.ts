import type { EquityPoint } from './types.ts'
import { zh } from './zh.ts'

/** Lines on the settled equity chart. Colors stay distinct on the black terminal. */
export const EQUITY_SERIES = [
  { key: 'btc_pnl' as const, label: zh.bitcoin, color: '#f59e0b' },
  { key: 'weather_pnl' as const, label: zh.weather, color: '#22d3ee' },
  { key: 'pnl' as const, label: zh.total, color: '#f5f5f5' },
]

export function hasBookSeries(points: EquityPoint[]): boolean {
  return points.some(
    (point) => typeof point.btc_pnl === 'number' || typeof point.weather_pnl === 'number',
  )
}

/** Three settled lines when the API split the books. Otherwise the combined line only. */
export function seriesFor(points: EquityPoint[]) {
  if (!hasBookSeries(points)) {
    return EQUITY_SERIES.filter((series) => series.key === 'pnl')
  }
  return EQUITY_SERIES
}

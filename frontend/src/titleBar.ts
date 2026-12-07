/**
 * Figure shown next to the Bitcoin price in the title bar.
 *
 * Dashboard `btc_price.change_24h` is `momentum_15m * 96`, a rough
 * extrapolation, not a 24-hour change and not paper P&L. Prefer the live
 * `microstructure.momentum_15m` (already a percent). Recover the same
 * 15-minute figure from `change_24h / 96` only when that field is missing.
 */
export const MOMENTUM_15M_EXTRAPOLATION = 96

export function titleBarMomentum15m(input: {
  momentum15m?: number | null
  change24h?: number | null
}): number | null {
  if (isFiniteNumber(input.momentum15m)) return input.momentum15m
  if (isFiniteNumber(input.change24h)) return input.change24h / MOMENTUM_15M_EXTRAPOLATION
  return null
}

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** Signed percent, four decimals, matching the microstructure momentum meter. */
export function formatMomentum15m(value: number): string {
  const sign = value >= 0 ? '+' : ''
  return `${sign}${value.toFixed(4)}%`
}

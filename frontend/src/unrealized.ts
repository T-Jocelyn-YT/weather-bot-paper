/**
 * Unsettled (mark-to-market) P&L.
 *
 * Settled bankroll, total_pnl, and the equity curve stay on the server.
 * This module only estimates a floating mark:
 *   size × (current buy-side price − entry price)
 * Yes/Up uses the Yes (outcome 0) price. No/Down uses the No (outcome 1) price.
 * A missing quote stays null. Nothing here invents a price.
 */

export interface SideQuote {
  yes: number
  no: number
}

export interface MarkTrade {
  settled: boolean
  direction: string
  size: number
  entry_price: number
  market_ticker: string
}

export interface UnrealizedSummary {
  /** Sum of marks that have a live price. Null when none of the open trades could be priced. */
  total: number | null
  open: number
  priced: number
  unpriced: number
}

export function isUnsettled(trade: { settled: boolean }): boolean {
  return !trade.settled
}

function finitePrice(value: unknown): number | null {
  const price = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(price) || price < 0 || price > 1) return null
  return price
}

/** Parse Polymarket `outcomePrices` (JSON string or array). Index 0 is Yes/Up, index 1 is No/Down. */
export function sideQuoteFromOutcomePrices(raw: unknown): SideQuote | null {
  let prices: unknown = raw
  if (typeof raw === 'string') {
    try {
      prices = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!Array.isArray(prices) || prices.length < 2) return null
  const yes = finitePrice(prices[0])
  const no = finitePrice(prices[1])
  if (yes == null || no == null) return null
  return { yes, no }
}

export function quoteFromGammaMarket(row: unknown): { id: string; quote: SideQuote } | null {
  if (!row || typeof row !== 'object') return null
  const market = row as { id?: unknown; outcomePrices?: unknown }
  if (market.id == null || market.id === '') return null
  const quote = sideQuoteFromOutcomePrices(market.outcomePrices)
  if (!quote) return null
  return { id: String(market.id), quote }
}

/** Yes price for yes/up, No price for no/down. Any other direction has no quote. */
export function buySidePrice(direction: string, quote: SideQuote | undefined | null): number | null {
  if (!quote) return null
  const side = direction.trim().toLowerCase()
  if (side === 'yes' || side === 'up') return finitePrice(quote.yes)
  if (side === 'no' || side === 'down') return finitePrice(quote.no)
  return null
}

/**
 * Floating P&L for an unsettled trade. Returns null for settled trades and
 * when the side's current price is unknown. Does not modify the trade.
 */
export function floatingPnl(trade: MarkTrade, quote: SideQuote | undefined | null): number | null {
  if (!isUnsettled(trade)) return null
  const mark = buySidePrice(trade.direction, quote)
  if (mark == null) return null
  if (!Number.isFinite(trade.size) || !Number.isFinite(trade.entry_price)) return null
  return trade.size * (mark - trade.entry_price)
}

export function quotesFromWindows(
  windows: Array<{ market_id: string; up_price: number; down_price: number }>
): Record<string, SideQuote> {
  const quotes: Record<string, SideQuote> = {}
  for (const window of windows) {
    if (!window?.market_id) continue
    const quote = sideQuoteFromOutcomePrices([window.up_price, window.down_price])
    if (!quote) continue
    quotes[String(window.market_id)] = quote
  }
  return quotes
}

/** `primary` fills gaps. `override` wins when both have a market id. */
export function mergeQuotes(
  primary: Record<string, SideQuote>,
  override: Record<string, SideQuote>
): Record<string, SideQuote> {
  return { ...primary, ...override }
}

export function summarizeUnrealized(
  trades: MarkTrade[],
  quotes: Record<string, SideQuote | undefined>
): UnrealizedSummary {
  const openTrades = trades.filter(isUnsettled)
  let total = 0
  let priced = 0
  for (const trade of openTrades) {
    const pnl = floatingPnl(trade, quotes[trade.market_ticker])
    if (pnl == null) continue
    total += pnl
    priced += 1
  }
  return {
    total: priced > 0 ? total : null,
    open: openTrades.length,
    priced,
    unpriced: openTrades.length - priced,
  }
}

export function formatMarkPnl(value: number): string {
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  if (value > 0) return `+$${abs}`
  if (value < 0) return `-$${abs}`
  return `+$${abs}`
}

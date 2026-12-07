import { quoteFromGammaMarket, type SideQuote } from './unrealized'

const GAMMA_MARKETS = 'https://gamma-api.polymarket.com/markets'
const CHUNK = 30

async function mapPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  if (items.length === 0) return
  let index = 0
  async function worker(): Promise<void> {
    while (index < items.length) {
      const current = items[index]
      index += 1
      await fn(current)
    }
  }
  const workers = Math.min(limit, items.length)
  await Promise.all(Array.from({ length: workers }, () => worker()))
}

function remember(quotes: Record<string, SideQuote>, row: unknown): void {
  const parsed = quoteFromGammaMarket(row)
  if (!parsed) return
  quotes[parsed.id] = parsed.quote
}

async function fetchChunk(ids: string[], quotes: Record<string, SideQuote>): Promise<void> {
  const params = ids.map(id => `id=${encodeURIComponent(id)}`).join('&')
  const response = await fetch(`${GAMMA_MARKETS}?${params}`, { cache: 'no-store' })
  if (!response.ok) return
  const data: unknown = await response.json()
  if (!Array.isArray(data)) return
  for (const row of data) remember(quotes, row)
}

async function fetchOne(id: string, quotes: Record<string, SideQuote>): Promise<void> {
  const response = await fetch(`${GAMMA_MARKETS}/${encodeURIComponent(id)}`, { cache: 'no-store' })
  if (!response.ok) return
  remember(quotes, await response.json())
}

/**
 * Live Yes/No prices from Polymarket's public market payload.
 * Markets that are missing or unparseable are omitted. Callers leave those P&Ls blank.
 */
export async function fetchMarketQuotes(ids: string[]): Promise<Record<string, SideQuote>> {
  const unique = [...new Set(ids.map(id => id.trim()).filter(Boolean))]
  const quotes: Record<string, SideQuote> = {}
  if (unique.length === 0) return quotes

  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += CHUNK) chunks.push(unique.slice(i, i + CHUNK))

  await Promise.all(chunks.map(async (chunk) => {
    try {
      await fetchChunk(chunk, quotes)
    } catch {
      // This chunk stays missing. Per-id lookups below fill what they can.
    }
  }))

  const missing = unique.filter(id => !quotes[id])
  await mapPool(missing, 6, async (id) => {
    try {
      await fetchOne(id, quotes)
    } catch {
      // No price for this market.
    }
  })

  return quotes
}

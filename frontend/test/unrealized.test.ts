import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  floatingPnl,
  formatMarkPnl,
  mergeQuotes,
  quoteFromGammaMarket,
  quotesFromWindows,
  sideQuoteFromOutcomePrices,
  summarizeUnrealized,
  type MarkTrade,
} from '../src/unrealized.ts'

function open(partial: Partial<MarkTrade> & Pick<MarkTrade, 'direction' | 'market_ticker'>): MarkTrade {
  return {
    settled: false,
    size: 10,
    entry_price: 0.5,
    ...partial,
  }
}

test('yes and up use the yes price; no and down use the no price', () => {
  const quote = { yes: 0.62, no: 0.4 }
  assert.ok(Math.abs((floatingPnl(open({ direction: 'yes', entry_price: 0.5, market_ticker: 'a' }), quote) ?? NaN) - 1.2) < 1e-9)
  assert.ok(Math.abs((floatingPnl(open({ direction: 'UP', entry_price: 0.5, market_ticker: 'a' }), quote) ?? NaN) - 1.2) < 1e-9)
  assert.ok(Math.abs((floatingPnl(open({ direction: 'no', entry_price: 0.35, market_ticker: 'a' }), quote) ?? NaN) - 0.5) < 1e-9)
  assert.ok(Math.abs((floatingPnl(open({ direction: 'down', entry_price: 0.505, market_ticker: 'a' }), quote) ?? NaN) - -1.05) < 1e-9)
})

test('missing, unknown, or settled positions are not given a number', () => {
  const quote = { yes: 0.6, no: 0.4 }
  const trade = open({ direction: 'up', entry_price: 0.4, market_ticker: '9', size: 10 })
  assert.equal(floatingPnl(trade, undefined), null)
  assert.equal(floatingPnl({ ...trade, direction: 'sideways' }, quote), null)
  assert.equal(floatingPnl({ ...trade, settled: true }, quote), null)
  assert.equal(trade.entry_price, 0.4)
})

test('a zero or one outcome price is a real quote', () => {
  const quote = sideQuoteFromOutcomePrices('["0", "1"]')
  assert.deepEqual(quote, { yes: 0, no: 1 })
  assert.equal(floatingPnl(open({ direction: 'up', entry_price: 0.495, market_ticker: 'm' }), quote), -4.95)
})

test('unparseable prices stay empty', () => {
  assert.equal(sideQuoteFromOutcomePrices('not-json'), null)
  assert.equal(sideQuoteFromOutcomePrices(['1.2', '0']), null)
  assert.equal(sideQuoteFromOutcomePrices(['0.4']), null)
  assert.equal(quoteFromGammaMarket({ id: 7626999, bestAsk: 0.5 }), null)
  assert.deepEqual(quoteFromGammaMarket({ id: 7626999, outcomePrices: ['0', '1'] }), {
    id: '7626999',
    quote: { yes: 0, no: 1 },
  })
})

test('summary sums priced open trades only and does not treat blanks as zero', () => {
  const trades: MarkTrade[] = [
    { settled: true, direction: 'up', size: 10, entry_price: 0.5, market_ticker: '1' },
    { settled: false, direction: 'no', size: 10, entry_price: 0.35, market_ticker: '2' },
    { settled: false, direction: 'up', size: 10, entry_price: 0.5, market_ticker: '3' },
  ]
  const quotes = {
    '1': { yes: 0.9, no: 0.1 },
    '2': { yes: 0.655, no: 0.345 },
  }
  const summary = summarizeUnrealized(trades, quotes)
  assert.equal(summary.open, 2)
  assert.equal(summary.priced, 1)
  assert.equal(summary.unpriced, 1)
  assert.ok(summary.total != null)
  assert.ok(Math.abs((summary.total ?? 0) - (10 * (0.345 - 0.35))) < 1e-9)
})

test('an empty open book does not invent a zero total', () => {
  const summary = summarizeUnrealized([], {})
  assert.equal(summary.total, null)
  assert.equal(summary.open, 0)
})

test('window quotes are fallback and a live quote overrides the same market', () => {
  const windows = quotesFromWindows([
    { market_id: '10', up_price: 0.495, down_price: 0.505 },
    { market_id: '11', up_price: 2, down_price: 0.4 },
  ])
  assert.deepEqual(windows['10'], { yes: 0.495, no: 0.505 })
  assert.equal(windows['11'], undefined)
  const merged = mergeQuotes(windows, { '10': { yes: 0.2, no: 0.8 } })
  assert.deepEqual(merged['10'], { yes: 0.2, no: 0.8 })
})

test('format keeps cents so a small mark is not shown as zero dollars', () => {
  assert.equal(formatMarkPnl(0), '+$0.00')
  assert.equal(formatMarkPnl(-0.05), '-$0.05')
  assert.equal(formatMarkPnl(1.2), '+$1.20')
})

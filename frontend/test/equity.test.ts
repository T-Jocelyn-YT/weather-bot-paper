import assert from 'node:assert/strict'
import test from 'node:test'
import { seriesFor } from '../src/equity.ts'

test('settled chart draws weather, bitcoin, and the total in Chinese', () => {
  const series = seriesFor([
    { timestamp: '2026-12-01T00:00:00', pnl: 3, bankroll: 53, btc_pnl: 5, weather_pnl: -2 },
  ])
  assert.deepEqual(series.map((item) => item.label), ['比特币', '天气', '总和'])
  assert.equal(new Set(series.map((item) => item.color)).size, 3)
  assert.deepEqual(series.map((item) => item.key), ['btc_pnl', 'weather_pnl', 'pnl'])
})

test('an older combined curve keeps the total line', () => {
  const series = seriesFor([
    { timestamp: '2026-12-01T00:00:00', pnl: 3, bankroll: 53 },
  ])
  assert.deepEqual(series.map((item) => item.label), ['总和'])
})

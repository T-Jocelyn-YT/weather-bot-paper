import assert from 'node:assert/strict'
import test from 'node:test'
import { formatMomentum15m, titleBarMomentum15m } from '../src/titleBar.ts'
import { zh } from '../src/zh.ts'

const sample15m = -0.25456475989574323

test('title bar prefers the live 15-minute momentum over the extrapolated change', () => {
  const change24h = sample15m * 96
  const shown = titleBarMomentum15m({ momentum15m: sample15m, change24h })
  assert.equal(shown, sample15m)
  assert.equal(formatMomentum15m(shown ?? 0), '-0.2546%')
  assert.equal(`${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%`, '-24.44%')
  assert.equal(zh.momentum15m, '15分钟')
})

test('recovers 15-minute momentum by dividing the extrapolated field by 96', () => {
  const change24h = sample15m * 96
  const recovered = titleBarMomentum15m({ change24h })
  assert.ok(recovered !== null)
  assert.ok(Math.abs((recovered ?? 0) - sample15m) < 1e-12)
  assert.equal(titleBarMomentum15m({ momentum15m: null, change24h }), recovered)
  assert.equal(titleBarMomentum15m({ momentum15m: Number.NaN, change24h: 12 }), 0.125)
})

test('a flat 15-minute print is shown and is not replaced by the extrapolated field', () => {
  assert.equal(titleBarMomentum15m({ momentum15m: 0, change24h: 4.8 }), 0)
  assert.equal(formatMomentum15m(0), '+0.0000%')
  assert.equal(formatMomentum15m(0.125), '+0.1250%')
})

test('missing price momentum leaves the percentage blank', () => {
  assert.equal(titleBarMomentum15m({}), null)
  assert.equal(titleBarMomentum15m({ momentum15m: Number.NaN, change24h: Number.NaN }), null)
  assert.equal(titleBarMomentum15m({ momentum15m: null, change24h: null }), null)
})

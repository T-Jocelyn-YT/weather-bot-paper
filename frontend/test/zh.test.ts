import assert from 'node:assert/strict'
import test from 'node:test'
import { formatMarketLabel, translateLog, weatherSignalTitle } from '../src/zh.ts'

test('log translation keeps the server numbers', () => {
  assert.equal(translateLog('Found 6 signals, 5 actionable'), '发现 6 条信号，5 条可执行')
  assert.equal(translateLog('Weather: 42 signals, 18 actionable'), '天气：42 条信号，18 条可执行')
  assert.equal(translateLog('Heartbeat: 7 pending trades, bankroll: $55.05'), '心跳：7 笔待结算，本金 $55.05')
  assert.equal(translateLog('Settled 1 trades: 1W/0L, P&L: $5.05'), '已结算 1 笔：1胜/0负，盈亏 $5.05')
  assert.equal(translateLog('No trades ready for settlement'), '暂无交易可结算')
  assert.equal(
    translateLog('WX Los Angeles: NO $10 @ 33% | high between 68-69F'),
    '天气 洛杉矶：否 $10 @ 33% | 最高 区间 68-69°F'
  )
  assert.equal(
    translateLog('BTC UP 8.00 contracts ($4.00 stake) @ 50% | btc-updown-5m-1796625900'),
    'BTC 涨 8.00 张（金额 $4.00）@ 50% | ' + formatMarketLabel('btc-updown-5m-1796625900')
  )
  assert.equal(
    translateLog('WX Los Angeles: NO 20.00 contracts ($4.00 stake) @ 20% | high between 68-69F'),
    '天气 洛杉矶：否 20.00 张（金额 $4.00）@ 20% | 最高 区间 68-69°F'
  )
  assert.equal(
    translateLog('  btc-updown-5m-1796625900: WIN +$5.05'),
    formatMarketLabel('btc-updown-5m-1796625900') + '：盈利 +$5.05'
  )
})

test('market labels do not invent prices', () => {
  assert.equal(
    formatMarketLabel('highest-temperature-in-los-angeles-on-december-7-2026'),
    '洛杉矶 12月7日 最高气温'
  )
  assert.match(formatMarketLabel('btc-updown-5m-1796626500'), /^BTC五分钟 \d{2}:\d{2}$/)
  assert.equal(
    weatherSignalTitle({
      city_key: 'miami',
      city_name: 'Miami',
      metric: 'high',
      direction: 'no',
      threshold_f: 84,
    }),
    '迈阿密 最高 否 84°F'
  )
})

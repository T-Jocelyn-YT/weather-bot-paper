/** Simplified Chinese copy for the read-only preview. Display only. */

export const zh = {
  documentTitle: '交易终端',
  windowTitle: '天气机器人 · 纸面预览',
  missingDashboard: '缺少仪表盘文件',
  terminal: '交易终端',
  running: '运行',
  idle: '空闲',
  sim: '模拟',
  preview: '预览',
  bank: '本金',
  pnl: '盈亏',
  open: '浮动',
  openTitle: '未结算盯市盈亏。不计入本金、已结算盈亏和净值曲线。',
  win: '胜率',
  trades: '笔数',
  initializing: '正在初始化',
  connectionError: '连接失败',
  retry: '重试',
  scan: '扫描',
  scanning: '扫描中…',
  microstructure: '微观结构',
  momentum: '动量',
  momentum15m: '15分钟',
  vwap: '均价偏离',
  sma: '均线交叉',
  volatility: '波动率',
  rsi: '强弱',
  equitySettled: '净值 · 已结算',
  equityTitle: '仅含已结算结果。未实现盯市不画入曲线。天气、比特币和总和各一条线。',
  bitcoin: '比特币',
  total: '总和',
  calibration: '校准',
  settled: '已结算',
  accuracy: '准确率',
  brier: '布里尔',
  brierGood: '良好',
  brierOk: '一般',
  brierPoor: '较差',
  predicted: '预测',
  actual: '实际',
  tracked: '已跟踪',
  systemLog: '系统日志',
  push: '推送',
  poll: '轮询',
  waitingEvents: '等待事件…',
  socketConnected: '实时连接已建立',
  pause: '暂停',
  start: '开始',
  lastRun: '上次',
  noScans: '尚无扫描',
  entries: '条',
  logOk: '[正常]',
  logErr: '[错误]',
  logWarn: '[警告]',
  logData: '[数据]',
  logTrade: '[交易]',
  logInfo: '[信息]',
  loadingGlobe: '正在加载地球…',
  markets: '市场',
  actionable: '可执行',
  edgeDistribution: '优势分布',
  btcWindows: 'BTC 窗口',
  noWindows: '暂无活跃窗口',
  windowLive: '进行中',
  windowNext: '下一场',
  ended: '已结束',
  weather: '天气',
  btcBook: '比特币本金',
  weatherBook: '天气本金',
  noWeather: '暂无天气数据',
  signals: '信号',
  noSignals: '暂无信号',
  waitCycle: '等待下一轮扫描',
  signal: '信号',
  direction: '方向',
  edge: '优势',
  model: '模型',
  size: '金额',
  trade: '下单',
  tradesPanel: '成交',
  noTrades: '暂无成交',
  tradesHint: '成交记录会显示在这里',
  status: '状态',
  market: '市场',
  time: '时间',
  pending: '待定',
  winResult: '盈利',
  lossResult: '亏损',
  unsettled: '未结算',
  unsettledTitle: '未结算盯市：规模 ×（当前是/否买价 − 开仓价）。不计入本金。',
  noQuote: '暂无现价',
  noDistribution: '暂无分布数据',
  noHistory: '暂无成交记录',
  chartAfterSettle: '结算后显示曲线',
  chartStart: '起点',
  seriesWeather: '天气',
  footerPreview: '只读预览',
  footerMark: '浮动盈亏为盯市，不计入本金',
  footerProducts: 'BTC 五分钟 + 气温',
  connected: '已连接',
  search: '搜索…',
  allStatus: '全部状态',
  clear: '清除',
  readOnlyError: '只读预览不会修改纸面接口',
  metricHigh: '最高',
  metricLow: '最低',
} as const

const DIRECTION: Record<string, string> = {
  up: '涨',
  down: '跌',
  yes: '是',
  no: '否',
  above: '高于',
  below: '低于',
  between: '区间',
}

const CITIES: Record<string, string> = {
  nyc: '纽约',
  'new york': '纽约',
  'new york city': '纽约',
  chicago: '芝加哥',
  miami: '迈阿密',
  'los angeles': '洛杉矶',
  'los_angeles': '洛杉矶',
  'los-angeles': '洛杉矶',
  denver: '丹佛',
}

const MONTHS: Record<string, string> = {
  january: '1月',
  february: '2月',
  march: '3月',
  april: '4月',
  may: '5月',
  june: '6月',
  july: '7月',
  august: '8月',
  september: '9月',
  october: '10月',
  november: '11月',
  december: '12月',
}

export function directionLabel(direction: string): string {
  return DIRECTION[direction.toLowerCase()] ?? direction
}

export function cityLabel(keyOrName: string, fallback?: string): string {
  const key = keyOrName.trim().toLowerCase()
  return CITIES[key] ?? CITIES[key.replace(/_/g, '-')] ?? CITIES[key.replace(/-/g, ' ')] ?? fallback ?? keyOrName
}

export function metricLabel(metric: string): string {
  if (metric === 'high') return zh.metricHigh
  if (metric === 'low') return zh.metricLow
  return metric
}

export function weatherSignalTitle(signal: {
  city_key: string
  city_name: string
  metric: string
  direction: string
  threshold_f: number
}): string {
  return `${cityLabel(signal.city_key, signal.city_name)} ${metricLabel(signal.metric)} ${directionLabel(signal.direction)} ${signal.threshold_f}°F`
}

/** Display label for a market slug. Numbers and prices are copied, not recomputed. */
export function formatMarketLabel(raw: string): string {
  const text = raw.trim()
  const btc = text.match(/^btc-updown-5m-(\d+)$/i)
  if (btc) {
    const when = new Date(Number(btc[1]) * 1000)
    if (!Number.isNaN(when.getTime())) {
      const clock = when.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
      return `BTC五分钟 ${clock}`
    }
    return 'BTC五分钟'
  }
  const weather = text.match(/^(highest|lowest)-temperature-in-([a-z0-9-]+)-on-([a-z]+)-(\d+)-(\d+)$/i)
  if (weather) {
    const kind = weather[1].toLowerCase() === 'highest' ? '最高气温' : '最低气温'
    const month = MONTHS[weather[3].toLowerCase()] ?? weather[3]
    return `${cityLabel(weather[2])} ${month}${weather[4]}日 ${kind}`
  }
  return text
}

const RESULT: Record<string, string> = {
  WIN: zh.winResult,
  LOSS: zh.lossResult,
  PENDING: zh.pending,
  YES: '是',
  NO: '否',
  UP: '涨',
  DOWN: '跌',
}

function resultWord(token: string): string {
  return RESULT[token.toUpperCase()] ?? token
}

/**
 * Translate known paper-bot log lines for display.
 * Amounts, counts, and prices are kept exactly as the server sent them.
 */
export function translateLog(message: string): string {
  const wxContracts = message.match(/^WX (.+): (YES|NO) ([\d.]+) contracts \(\$([\d.]+) stake\) @ (\d+)% \| ([a-z]+) ([a-z]+) (\d+(?:-\d+)?)F$/i)
  if (wxContracts) {
    return `天气 ${cityLabel(wxContracts[1])}：${resultWord(wxContracts[2])} ${wxContracts[3]} 张（金额 $${wxContracts[4]}）@ ${wxContracts[5]}% | ${metricLabel(wxContracts[6].toLowerCase())} ${directionLabel(wxContracts[7].toLowerCase())} ${wxContracts[8]}°F`
  }

  const wx = message.match(/^WX (.+): (YES|NO) \$(\d+) @ (\d+)% \| ([a-z]+) ([a-z]+) (\d+(?:-\d+)?)F$/i)
  if (wx) {
    return `天气 ${cityLabel(wx[1])}：${resultWord(wx[2])} $${wx[3]} @ ${wx[4]}% | ${metricLabel(wx[5].toLowerCase())} ${directionLabel(wx[6].toLowerCase())} ${wx[7]}°F`
  }

  const btcContracts = message.match(/^BTC (UP|DOWN) ([\d.]+) contracts \(\$([\d.]+) stake\) @ (\d+)% \| (.+)$/i)
  if (btcContracts) {
    return `BTC ${resultWord(btcContracts[1])} ${btcContracts[2]} 张（金额 $${btcContracts[3]}）@ ${btcContracts[4]}% | ${formatMarketLabel(btcContracts[5])}`
  }

  const btc = message.match(/^BTC (UP|DOWN) \$(\d+) @ (\d+)% \| (.+)$/i)
  if (btc) {
    return `BTC ${resultWord(btc[1])} $${btc[2]} @ ${btc[3]}% | ${formatMarketLabel(btc[4])}`
  }

  const manual = message.match(/^Manual BTC trade: (UP|DOWN|YES|NO) (.+)$/i)
  if (manual) {
    return `手动 BTC 交易：${resultWord(manual[1])} ${formatMarketLabel(manual[2])}`
  }

  const settledLine = message.match(/^\s*(.+):\s+(WIN|LOSS|PENDING)\s+(\S+)\s*$/)
  if (settledLine && !settledLine[1].includes('Settled')) {
    return `${formatMarketLabel(settledLine[1])}：${resultWord(settledLine[2])} ${settledLine[3]}`
  }

  const rules: Array<[RegExp, (...parts: string[]) => string]> = [
    [/^Found (\d+) signals, (\d+) actionable$/, (_m, n, a) => `发现 ${n} 条信号，${a} 条可执行`],
    [/^Weather: (\d+) signals, (\d+) actionable$/, (_m, n, a) => `天气：${n} 条信号，${a} 条可执行`],
    [/^Executed (\d+) BTC trade\(s\)$/, (_m, n) => `已执行 ${n} 笔 BTC 交易`],
    [/^Executed (\d+) weather trade\(s\)$/, (_m, n) => `已执行 ${n} 笔天气交易`],
    [/^Settled (\d+) trades: (\d+)W\/(\d+)L, P&L: (.+)$/, (_m, n, w, l, money) => `已结算 ${n} 笔：${w}胜/${l}负，盈亏 ${money}`],
    [/^Processing (\d+) pending trades$/, (_m, n) => `正在处理 ${n} 笔待结算交易`],
    [/^Heartbeat: (\d+) pending trades, bankroll: (.+)$/, (_m, n, money) => `心跳：${n} 笔待结算，本金 ${money}`],
    [/^Max pending trades reached \((.+)\)$/, (_m, counts) => `未结算笔数已达上限（${counts}）`],
    [/^Daily loss limit hit: (.+) \(limit: (.+)\)\. Stopping BTC trades\.$/, (_m, pnl, limit) => `触及单日亏损上限：${pnl}（上限 ${limit}）。已停止比特币交易。`],
    [/^Daily loss limit hit: (.+) \(limit: (.+)\)\. Stopping trades\.$/, (_m, pnl, limit) => `触及单日亏损上限：${pnl}（上限 ${limit}）。已停止交易。`],
    [/^BTC bankroll too low: (.+)$/, (_m, money) => `比特币本金不足：${money}`],
    [/^Weather bankroll too low: (.+)$/, (_m, money) => `天气本金不足：${money}`],
    [/^Bankroll too low: (.+)$/, (_m, money) => `本金不足：${money}`],
    [/^Weather allocation limit reached: (.+)$/, (_m, money) => `天气仓位已达上限：${money}`],
    [/^Bot reset: (\d+) trades deleted\. Fresh start with (.+)$/, (_m, n, money) => `已重置：删除 ${n} 笔交易。本金恢复为 ${money}`],
    [/^Scan error: (.*)$/, (_m, detail) => `扫描出错：${detail}`],
    [/^Weather scan error: (.*)$/, (_m, detail) => `天气扫描出错：${detail}`],
    [/^Settlement error: (.*)$/, (_m, detail) => `结算出错：${detail}`],
    [/^Heartbeat failed: (.*)$/, (_m, detail) => `心跳失败：${detail}`],
  ]

  for (const [pattern, format] of rules) {
    const match = message.match(pattern)
    if (match) return format(...match)
  }

  const exact: Record<string, string> = {
    'No new trades executed': '没有新成交',
    'No new weather trades executed': '没有新的天气成交',
    'Scanning BTC 5-min markets...': '正在扫描 BTC 五分钟市场…',
    'Scanning weather temperature markets...': '正在扫描气温市场…',
    'No actionable BTC signals': '没有可执行的 BTC 信号',
    'No actionable weather signals': '没有可执行的天气信号',
    'Bot state not initialized': '机器人状态未初始化',
    'Bot is paused, skipping trades': '机器人已暂停，跳过交易',
    'Bot is paused, skipping weather trades': '机器人已暂停，跳过天气交易',
    'BTC book is paused, skipping BTC trades': '比特币已暂停，跳过比特币交易',
    'Weather book is paused, skipping weather trades': '天气已暂停，跳过天气交易',
    'Skipping BTC trade: entry price missing or zero': '跳过比特币交易：入场价缺失或为零',
    'Skipping weather trade: entry price missing or zero': '跳过天气交易：入场价缺失或为零',
    'Skipping BTC trade: book has no cash left for another position': '跳过比特币交易：该本金已无余量再开一笔',
    'Skipping weather trade: book has no cash left for another position': '跳过天气交易：该本金已无余量再开一笔',
    'BTC book started': '比特币已启动',
    'BTC book paused': '比特币已暂停',
    'Weather book started': '天气已启动',
    'Weather book paused': '天气已暂停',
    'Checking BTC trade settlements...': '正在检查 BTC 结算…',
    'No pending trades to settle': '没有待结算交易',
    'No trades ready for settlement': '暂无交易可结算',
    'Heartbeat: Bot state not initialized': '心跳：机器人状态未初始化',
    'Scheduler already running': '调度器已在运行',
    'BTC 5-min trading scheduler started': 'BTC 五分钟调度器已启动',
    'Scheduler not running': '调度器未运行',
    'Scheduler stopped': '调度器已停止',
    'Manual scan triggered': '已触发手动扫描',
    'Manual settlement triggered': '已触发手动结算',
    'Manual scan triggered (BTC + Weather)': '已触发手动扫描（BTC + 天气）',
    'BTC 5-min trading bot initialized': 'BTC 五分钟交易机器人已初始化',
    'Trading bot started': '交易机器人已启动',
    'Trading bot paused': '交易机器人已暂停',
    'Connected to BTC trading bot': '已连接 BTC 交易机器人',
    'WebSocket connected': zh.socketConnected,
  }

  return exact[message] ?? message
}

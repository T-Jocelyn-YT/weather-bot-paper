import { motion } from 'framer-motion'
import type { BotStats } from '../types'
import type { UnrealizedSummary } from '../unrealized'
import { formatMarkPnl } from '../unrealized'
import { zh } from '../zh'

interface Props {
  stats: BotStats
  unrealized?: UnrealizedSummary
}

function formatBank(value: number): string {
  if (Math.abs(value) >= 1000) return `$${(value / 1000).toFixed(1)}K`
  if (Number.isInteger(value)) return `$${value.toFixed(0)}`
  return `$${value.toFixed(2)}`
}

export function StatsCards({ stats, unrealized }: Props) {
  const winRate = stats.total_trades > 0 ? (stats.winning_trades / stats.total_trades * 100) : 0
  const returnPercent = stats.bankroll - stats.total_pnl > 0
    ? ((stats.total_pnl / (stats.bankroll - stats.total_pnl)) * 100)
    : 0
  const showBooks = typeof stats.btc_bankroll === 'number' && typeof stats.weather_bankroll === 'number'

  return (
    <div className="flex items-center gap-3">
      <motion.div className="flex items-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <span className="text-[10px] text-neutral-600 uppercase">{zh.bank}</span>
        <span className="text-sm font-semibold tabular-nums text-neutral-100">
          {formatBank(stats.bankroll)}
        </span>
      </motion.div>

      {showBooks && (
        <>
          <motion.div className="flex items-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} title={zh.btcBook}>
            <span className={`w-1.5 h-1.5 rounded-full ${stats.btc_is_running ? 'bg-green-500' : 'bg-neutral'}`} />
            <span className="text-[10px] text-neutral-500 uppercase">BTC</span>
            <span className="text-sm font-semibold tabular-nums text-neutral-100">{formatBank(stats.btc_bankroll as number)}</span>
          </motion.div>
          <motion.div className="flex items-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} title={zh.weatherBook}>
            <span className={`w-1.5 h-1.5 rounded-full ${stats.weather_is_running ? 'bg-cyan-400' : 'bg-neutral'}`} />
            <span className="text-[10px] text-neutral-500 uppercase">{zh.weather}</span>
            <span className="text-sm font-semibold tabular-nums text-neutral-100">{formatBank(stats.weather_bankroll as number)}</span>
          </motion.div>
        </>
      )}

      <div className="w-px h-3 bg-neutral-800" />

      <motion.div className="flex items-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.05 }}>
        <span className="text-[10px] text-neutral-600 uppercase">{zh.pnl}</span>
        <span className={`text-sm font-semibold tabular-nums ${stats.total_pnl >= 0 ? 'text-green-500 glow-green' : 'text-red-500 glow-red'}`}>
          {stats.total_pnl >= 0 ? '+' : ''}${Math.abs(stats.total_pnl).toFixed(0)}
        </span>
        <span className={`text-[10px] tabular-nums ${returnPercent >= 0 ? 'text-green-500/60' : 'text-red-500/60'}`}>
          {returnPercent >= 0 ? '+' : ''}{returnPercent.toFixed(1)}%
        </span>
      </motion.div>

      {unrealized && (
        <>
          <div className="w-px h-3 bg-neutral-800" />
          <motion.div
            className="flex items-center gap-1.5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.08 }}
            title={zh.openTitle}
          >
            <span className="text-[10px] text-amber-500/80 uppercase">{zh.open}</span>
            {unrealized.open === 0 ? (
              <span className="text-sm font-semibold tabular-nums text-neutral-500">+$0.00</span>
            ) : unrealized.total == null ? (
              <span className="text-sm font-semibold tabular-nums text-neutral-600" />
            ) : (
              <span className="text-sm font-semibold tabular-nums text-amber-400">
                {formatMarkPnl(unrealized.total)}
              </span>
            )}
            <span className="text-[10px] text-neutral-600 tabular-nums">
              {unrealized.unpriced > 0 ? `${unrealized.priced}/${unrealized.open}` : unrealized.open}
            </span>
          </motion.div>
        </>
      )}

      <div className="w-px h-3 bg-neutral-800" />

      <motion.div className="flex items-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
        <span className="text-[10px] text-neutral-600 uppercase">{zh.win}</span>
        <span className={`text-sm font-semibold tabular-nums ${winRate >= 55 ? 'text-green-500' : winRate >= 45 ? 'text-yellow-500' : 'text-red-500'}`}>
          {winRate.toFixed(0)}%
        </span>
        <span className="text-[10px] text-neutral-600 tabular-nums">
          {stats.winning_trades}/{stats.total_trades}
        </span>
      </motion.div>

      <div className="w-px h-3 bg-neutral-800" />

      <motion.div className="flex items-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>
        <span className="text-[10px] text-neutral-600 uppercase">{zh.trades}</span>
        <span className="text-sm font-semibold tabular-nums text-neutral-100">{stats.total_trades}</span>
        {stats.is_running && <div className="live-dot" />}
      </motion.div>
    </div>
  )
}

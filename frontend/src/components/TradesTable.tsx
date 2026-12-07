import { formatDistanceToNow } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { Trade } from '../types'
import { platformStyles } from '../utils'
import { floatingPnl, formatMarkPnl, isUnsettled, type SideQuote } from '../unrealized'
import { directionLabel, formatMarketLabel, zh } from '../zh'

interface Props {
  trades: Trade[]
  quotes?: Record<string, SideQuote | undefined>
}

type SortKey = 'timestamp' | 'size' | 'pnl' | 'result'
type SortDir = 'asc' | 'desc'

function pnlSortValue(trade: Trade, quotes: Record<string, SideQuote | undefined>): number | null {
  if (!isUnsettled(trade)) return trade.pnl
  return floatingPnl(trade, quotes[trade.market_ticker])
}

function PnlCell({ trade, quote }: { trade: Trade; quote: SideQuote | undefined }) {
  if (!isUnsettled(trade)) {
    if (trade.pnl == null) return <span />
    return (
      <span className={`font-semibold tabular-nums ${trade.pnl >= 0 ? 'text-green-500' : 'text-red-500'}`}>
        {trade.pnl >= 0 ? '+' : ''}${trade.pnl.toFixed(0)}
      </span>
    )
  }

  const mark = floatingPnl(trade, quote)
  if (mark == null) return <span title={zh.noQuote} />

  return (
    <span
      className="inline-flex flex-col items-end leading-none"
      title={zh.unsettledTitle}
    >
      <span className="font-semibold tabular-nums text-amber-400">{formatMarkPnl(mark)}</span>
      <span className="text-[8px] uppercase tracking-wide text-amber-500/80">{zh.unsettled}</span>
    </span>
  )
}

export function TradesTable({ trades, quotes = {} }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('timestamp')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  const sortedTrades = useMemo(() => {
    return [...trades].sort((a, b) => {
      let aVal: number | string, bVal: number | string
      switch (sortKey) {
        case 'timestamp':
          aVal = new Date(a.timestamp).getTime()
          bVal = new Date(b.timestamp).getTime()
          break
        case 'size':
          aVal = a.size; bVal = b.size; break
        case 'pnl': {
          const aPnl = pnlSortValue(a, quotes)
          const bPnl = pnlSortValue(b, quotes)
          if (aPnl == null && bPnl == null) return 0
          if (aPnl == null) return 1
          if (bPnl == null) return -1
          aVal = aPnl
          bVal = bPnl
          break
        }
        case 'result':
          aVal = a.result; bVal = b.result; break
        default: return 0
      }
      if (typeof aVal === 'string') {
        return sortDir === 'asc'
          ? aVal.localeCompare(bVal as string)
          : (bVal as string).localeCompare(aVal)
      }
      return sortDir === 'asc' ? aVal - (bVal as number) : (bVal as number) - aVal
    })
  }, [trades, quotes, sortKey, sortDir])

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return <ArrowUpDown className="w-2.5 h-2.5 text-neutral-600" />
    return sortDir === 'asc'
      ? <ArrowUp className="w-2.5 h-2.5 text-amber-500" />
      : <ArrowDown className="w-2.5 h-2.5 text-amber-500" />
  }

  if (trades.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-neutral-600">
        <p className="text-xs">{zh.noTrades}</p>
        <p className="text-[10px] mt-0.5">{zh.tradesHint}</p>
      </div>
    )
  }

  return (
    <table className="w-full">
      <thead className="sticky top-0 bg-[#0a0a0a] z-10">
        <tr className="text-neutral-600 text-left text-[10px] border-b border-neutral-800">
          <th className="py-1.5 px-1.5 font-medium w-5"></th>
          <th
            className="py-1.5 px-1.5 font-medium cursor-pointer hover:text-neutral-400"
            onClick={() => handleSort('result')}
          >
            <div className="flex items-center gap-0.5">
              {zh.status} <SortIcon column="result" />
            </div>
          </th>
          <th className="py-1.5 px-1.5 font-medium">{zh.market}</th>
          <th className="py-1.5 px-1.5 font-medium text-center">{zh.direction}</th>
          <th
            className="py-1.5 px-1.5 font-medium text-right cursor-pointer hover:text-neutral-400"
            onClick={() => handleSort('size')}
          >
            <div className="flex items-center justify-end gap-0.5">
              {zh.size} <SortIcon column="size" />
            </div>
          </th>
          <th
            className="py-1.5 px-1.5 font-medium text-right cursor-pointer hover:text-neutral-400"
            onClick={() => handleSort('pnl')}
          >
            <div className="flex items-center justify-end gap-0.5">
              {zh.pnl} <SortIcon column="pnl" />
            </div>
          </th>
          <th
            className="py-1.5 px-1.5 font-medium text-right cursor-pointer hover:text-neutral-400"
            onClick={() => handleSort('timestamp')}
          >
            <div className="flex items-center justify-end gap-0.5">
              {zh.time} <SortIcon column="timestamp" />
            </div>
          </th>
        </tr>
      </thead>
      <tbody>
        <AnimatePresence>
          {sortedTrades.map((trade, i) => {
            const isPending = trade.result === 'pending'
            const isWin = trade.result === 'win'
            const isUp = trade.direction === 'up'
            const style = platformStyles[trade.platform?.toLowerCase()]

            return (
              <motion.tr
                key={trade.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.02 }}
                className="border-b border-neutral-800/50 hover:bg-neutral-800/30 text-[11px]"
              >
                <td className="py-1 px-1.5">
                  {style && (
                    <span className={`platform-badge ${style.badge}`}>
                      {style.icon}
                    </span>
                  )}
                </td>
                <td className="py-1 px-1.5">
                  <span className={`text-[9px] font-medium uppercase ${
                    isPending ? 'text-amber-500' : isWin ? 'text-green-500' : 'text-red-500'
                  }`}>
                    {isPending ? zh.pending : isWin ? zh.winResult : zh.lossResult}
                  </span>
                </td>
                <td className="py-1 px-1.5">
                  <span className="text-neutral-400 truncate block max-w-[150px]" title={trade.event_slug || trade.market_ticker}>
                    {formatMarketLabel(trade.event_slug || trade.market_ticker)}
                  </span>
                </td>
                <td className="py-1 px-1.5 text-center">
                  <span className={`text-[10px] font-semibold uppercase ${isUp ? 'text-green-500' : 'text-red-500'}`}>
                    {directionLabel(trade.direction)}
                  </span>
                </td>
                <td className="py-1 px-1.5 text-right text-neutral-300 tabular-nums">
                  ${trade.size.toFixed(0)}
                </td>
                <td className="py-1 px-1.5 text-right">
                  <PnlCell trade={trade} quote={quotes[trade.market_ticker]} />
                </td>
                <td className="py-1 px-1.5 text-right text-[10px] text-neutral-600 tabular-nums">
                  {formatDistanceToNow(new Date(trade.timestamp), { addSuffix: false, locale: zhCN })}
                </td>
              </motion.tr>
            )
          })}
        </AnimatePresence>
      </tbody>
    </table>
  )
}

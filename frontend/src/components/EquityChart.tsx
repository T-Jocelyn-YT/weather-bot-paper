import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from 'recharts'
import { motion } from 'framer-motion'
import type { EquityPoint } from '../types'
import { seriesFor } from '../equity'
import { zh } from '../zh'

interface Props {
  data: EquityPoint[]
  initialBankroll: number
}

const EquityTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || !payload.length) return null

  return (
    <div className="bg-[#0a0a0a] border border-neutral-800 px-2 py-1.5">
      <p className="text-[10px] text-neutral-500 mb-0.5">{label}</p>
      {payload.map((item: { dataKey?: string; name?: string; value?: number; color?: string }) => {
        const value = Number(item.value ?? 0)
        return (
          <p
            key={String(item.dataKey)}
            className="text-[11px] font-semibold tabular-nums"
            style={{ color: item.color }}
          >
            {item.name} {value >= 0 ? '+' : ''}${value.toFixed(2)}
          </p>
        )
      })}
    </div>
  )
}

export function EquityChart({ data, initialBankroll }: Props) {
  if (data.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-neutral-600">
        <p className="text-xs">{zh.noHistory}</p>
        <p className="text-[10px] mt-0.5">{zh.chartAfterSettle}</p>
      </div>
    )
  }

  const series = seriesFor(data)
  const chartData = [
    { timestamp: zh.chartStart, pnl: 0, btc_pnl: 0, weather_pnl: 0, bankroll: initialBankroll },
    ...data.map(d => ({
      ...d,
      btc_pnl: d.btc_pnl ?? 0,
      weather_pnl: d.weather_pnl ?? 0,
      timestamp: new Date(d.timestamp).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
    }))
  ]

  const values = chartData.flatMap(point => series.map(item => Number(point[item.key] ?? 0)))
  const minPnl = Math.min(0, ...values)
  const maxPnl = Math.max(0, ...values)
  const padding = Math.max(Math.abs(minPnl), Math.abs(maxPnl), 1) * 0.2

  return (
    <motion.div
      className="h-full"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 4, right: 5, left: -15, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" vertical={false} />

          <XAxis
            dataKey="timestamp"
            stroke="#525252"
            fontSize={9}
            tickLine={false}
            axisLine={false}
            dy={5}
            fontFamily="JetBrains Mono"
          />

          <YAxis
            stroke="#525252"
            fontSize={9}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => `$${value}`}
            domain={[minPnl - padding, maxPnl + padding]}
            dx={-5}
            fontFamily="JetBrains Mono"
          />

          <Tooltip content={<EquityTooltip />} />
          <Legend
            verticalAlign="top"
            height={16}
            iconType="plainline"
            iconSize={10}
            wrapperStyle={{ fontSize: 9, lineHeight: '12px' }}
          />
          <ReferenceLine y={0} stroke="#262626" strokeDasharray="3 3" />

          {series.map(item => (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.label}
              stroke={item.color}
              strokeWidth={item.key === 'pnl' ? 2 : 1.25}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </motion.div>
  )
}

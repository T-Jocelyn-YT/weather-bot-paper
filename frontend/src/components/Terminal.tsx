import { useEffect, useRef, useState, useCallback } from 'react'
import { Play, Pause, RefreshCw } from 'lucide-react'
import { apiOrigin } from '../api'
import { translateLog, zh } from '../zh'

interface LogEntry {
  timestamp: string
  type: 'info' | 'success' | 'warning' | 'error' | 'data' | 'trade' | 'heartbeat'
  message: string
  data?: Record<string, any>
}

interface Props {
  isRunning: boolean
  btcRunning?: boolean
  weatherRunning?: boolean
  lastRun: string | null
  stats: {
    total_trades: number
    total_pnl: number
  }
  onStart?: () => void
  onStop?: () => void
  onStartBtc?: () => void
  onStopBtc?: () => void
  onStartWeather?: () => void
  onStopWeather?: () => void
  onScan?: () => void
}

const API_URL = apiOrigin()
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws/events'

export function Terminal({
  isRunning,
  btcRunning,
  weatherRunning,
  lastRun,
  onStart,
  onStop,
  onStartBtc,
  onStopBtc,
  onStartWeather,
  onStopWeather,
  onScan,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [cursorVisible, setCursorVisible] = useState(true)
  const [wsConnected, setWsConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Fetch initial events
  const fetchEvents = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/events?limit=30`)
      if (res.ok) {
        const events = await res.json()
        setLogs(events.filter((e: LogEntry) => e.type !== 'heartbeat'))
      }
    } catch (err) {
      console.error('Failed to fetch events:', err)
    }
  }, [])

  // WebSocket connection
  useEffect(() => {
    const connectWs = () => {
      try {
        const ws = new WebSocket(WS_URL)
        wsRef.current = ws

        ws.onopen = () => {
          setWsConnected(true)
          setLogs(prev => [...prev, {
            timestamp: new Date().toISOString(),
            type: 'success',
            message: zh.socketConnected
          }])
        }

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data)
            if (data.type === 'heartbeat') return // Skip heartbeats
            setLogs(prev => [...prev.slice(-100), data])
          } catch (e) {
            console.error('Failed to parse WebSocket message:', e)
          }
        }

        ws.onclose = () => {
          setWsConnected(false)
          wsRef.current = null
          // Attempt reconnect after 5 seconds
          reconnectTimeoutRef.current = setTimeout(connectWs, 5000)
        }

        ws.onerror = () => {
          ws.close()
        }
      } catch (err) {
        // Fallback to polling if WebSocket fails
        setWsConnected(false)
      }
    }

    // Initial fetch and connect
    fetchEvents()
    connectWs()

    return () => {
      if (wsRef.current) {
        wsRef.current.close()
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current)
      }
    }
  }, [fetchEvents])

  // Polling fallback if WebSocket not connected
  useEffect(() => {
    if (wsConnected) return

    const interval = setInterval(fetchEvents, 5000)
    return () => clearInterval(interval)
  }, [wsConnected, fetchEvents])

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [logs])

  // Cursor blink
  useEffect(() => {
    const interval = setInterval(() => {
      setCursorVisible(v => !v)
    }, 500)
    return () => clearInterval(interval)
  }, [])

  const formatTime = (timestamp: string) => {
    try {
      return new Date(timestamp).toLocaleTimeString('zh-CN', { hour12: false })
    } catch {
      return '--:--:--'
    }
  }

  const getTypeColor = (type: LogEntry['type']) => {
    switch (type) {
      case 'success': return 'text-green-500'
      case 'error': return 'text-red-500'
      case 'warning': return 'text-amber-500'
      case 'data': return 'text-blue-500'
      case 'trade': return 'text-purple-500'
      default: return 'text-neutral-400'
    }
  }

  const getTypePrefix = (type: LogEntry['type']) => {
    switch (type) {
      case 'success': return zh.logOk
      case 'error': return zh.logErr
      case 'warning': return zh.logWarn
      case 'data': return zh.logData
      case 'trade': return zh.logTrade
      default: return zh.logInfo
    }
  }

  return (
    <div className="terminal h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-neutral-800">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
          </div>
          <span className="text-[10px] text-neutral-500 uppercase tracking-wider ml-2">{zh.systemLog}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <div className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-amber-500'}`} />
            <span className="text-[10px] text-neutral-600">
              {wsConnected ? zh.push : zh.poll}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {isRunning && <div className="live-dot" />}
            <span className="text-[10px] text-neutral-600">
              {isRunning ? zh.running : zh.idle}
            </span>
          </div>
        </div>
      </div>

      {/* Log content */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-0.5 min-h-0">
        {logs.length === 0 ? (
          <div className="text-neutral-600 text-xs">{zh.waitingEvents}</div>
        ) : (
          logs.map((log, i) => (
            <div key={i} className="flex gap-2 text-xs leading-relaxed">
              <span className="text-neutral-600 tabular-nums shrink-0">
                {formatTime(log.timestamp)}
              </span>
              <span className={`shrink-0 ${getTypeColor(log.type)}`}>
                {getTypePrefix(log.type)}
              </span>
              <span className={getTypeColor(log.type)}>
                {translateLog(log.message)}
              </span>
            </div>
          ))
        )}

        {/* Cursor line */}
        <div className="flex gap-2 text-xs">
          <span className="text-neutral-600 tabular-nums">
            {formatTime(new Date().toISOString())}
          </span>
          <span className="text-green-500">{'>'}</span>
          <span className={`text-green-500 ${cursorVisible ? 'opacity-100' : 'opacity-0'}`}>_</span>
        </div>
      </div>

      {/* Footer with controls */}
      <div className="px-3 py-2 border-t border-neutral-800 flex justify-between items-center">
        <div className="flex items-center gap-2">
          {onStart && onStop && (
            <button
              onClick={isRunning ? onStop : onStart}
              className={`flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase tracking-wider border transition-colors ${
                isRunning
                  ? 'border-amber-500/30 text-amber-500 hover:bg-amber-500/10'
                  : 'border-green-500/30 text-green-500 hover:bg-green-500/10'
              }`}
            >
              {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {isRunning ? zh.pause : zh.start}
            </button>
          )}
          {onStartBtc && onStopBtc && (
            <button
              onClick={btcRunning ? onStopBtc : onStartBtc}
              className={`px-2 py-1 text-[10px] uppercase tracking-wider border transition-colors ${
                btcRunning
                  ? 'border-amber-500/30 text-amber-500 hover:bg-amber-500/10'
                  : 'border-green-500/30 text-green-500 hover:bg-green-500/10'
              }`}
            >
              BTC {btcRunning ? zh.pause : zh.start}
            </button>
          )}
          {onStartWeather && onStopWeather && (
            <button
              onClick={weatherRunning ? onStopWeather : onStartWeather}
              className={`px-2 py-1 text-[10px] uppercase tracking-wider border transition-colors ${
                weatherRunning
                  ? 'border-amber-500/30 text-amber-500 hover:bg-amber-500/10'
                  : 'border-green-500/30 text-green-500 hover:bg-green-500/10'
              }`}
            >
              {zh.weather} {weatherRunning ? zh.pause : zh.start}
            </button>
          )}
          {onScan && (
            <button
              onClick={onScan}
              className="flex items-center gap-1.5 px-2 py-1 text-[10px] uppercase tracking-wider border border-blue-500/30 text-blue-500 hover:bg-blue-500/10 transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              {zh.scan}
            </button>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-[10px] text-neutral-600">
            {lastRun ? `${zh.lastRun} ${formatTime(lastRun)}` : zh.noScans}
          </span>
          <span className="text-[10px] text-neutral-600 tabular-nums">
            {logs.length} {zh.entries}
          </span>
        </div>
      </div>
    </div>
  )
}

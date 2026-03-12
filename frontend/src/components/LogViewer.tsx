import React, { useEffect, useRef, useState } from 'react'
import { RefreshCw, ChevronDown } from 'lucide-react'

interface Props {
  lines: string[]
  loading?: boolean
  onRefresh?: () => void
  onTailChange?: (n: number) => void
  tail?: number
}

const TAIL_OPTIONS = [50, 100, 200, 500, 1000]

export default function LogViewer({ lines, loading, onRefresh, onTailChange, tail = 200 }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = useState(true)

  useEffect(() => {
    if (autoScroll) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [lines, autoScroll])

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-gray-900 rounded-t-lg border-b border-gray-700">
        <div className="flex items-center gap-3 text-xs text-gray-400">
          <span>{lines.length} lignes</span>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="accent-blue-500"
            />
            Auto-scroll
          </label>
          <div className="flex items-center gap-1">
            <span>Tail:</span>
            <select
              value={tail}
              onChange={(e) => onTailChange?.(Number(e.target.value))}
              className="bg-gray-800 text-gray-300 rounded px-1 py-0.5 text-xs"
            >
              {TAIL_OPTIONS.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="p-1.5 text-gray-400 hover:text-white transition-colors disabled:opacity-50"
          title="Rafraîchir"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Log output */}
      <div className="flex-1 overflow-y-auto bg-gray-950 rounded-b-lg p-4 font-mono text-xs text-gray-300 leading-5 min-h-0">
        {lines.length === 0 && !loading && (
          <p className="text-gray-600 italic">Aucun log disponible</p>
        )}
        {lines.map((line, i) => {
          const isErr = /\b(error|err|fatal|exception|panic)\b/i.test(line)
          const isWarn = /\b(warn|warning)\b/i.test(line)
          return (
            <div
              key={i}
              className={`whitespace-pre-wrap break-all ${
                isErr ? 'text-red-400' : isWarn ? 'text-yellow-400' : ''
              }`}
            >
              {line}
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}

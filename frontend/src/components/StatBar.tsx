import React from 'react'

interface Props {
  label: string
  value: number
  unit?: string
  color?: 'blue' | 'purple' | 'emerald' | 'orange'
}

const colorMap: Record<string, string> = {
  blue: 'bg-blue-500',
  purple: 'bg-purple-500',
  emerald: 'bg-emerald-500',
  orange: 'bg-orange-500',
}

export default function StatBar({ label, value, unit = '%', color = 'blue' }: Props) {
  const pct = Math.min(100, Math.max(0, value))
  const bar = colorMap[color] ?? 'bg-blue-500'

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-7 text-gray-400 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${bar}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-12 text-right text-gray-600 font-mono">
        {value.toFixed(1)}{unit}
      </span>
    </div>
  )
}

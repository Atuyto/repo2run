import React from 'react'

interface Props {
  state: string
  status?: string
}

const stateConfig: Record<string, { label: string; classes: string; dot: string }> = {
  running: { label: 'En cours', classes: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500 animate-pulse' },
  exited:  { label: 'Arrêté',   classes: 'bg-gray-100 text-gray-600 border-gray-200',         dot: 'bg-gray-400' },
  paused:  { label: 'Pausé',    classes: 'bg-yellow-50 text-yellow-700 border-yellow-200',    dot: 'bg-yellow-500' },
  created: { label: 'Créé',     classes: 'bg-blue-50 text-blue-700 border-blue-200',          dot: 'bg-blue-500' },
  dead:    { label: 'Mort',     classes: 'bg-red-50 text-red-700 border-red-200',             dot: 'bg-red-500' },
}

export default function StatusBadge({ state, status }: Props) {
  const cfg = stateConfig[state] ?? { label: state, classes: 'bg-gray-100 text-gray-600 border-gray-200', dot: 'bg-gray-400' }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border shrink-0 ${cfg.classes}`}
      title={status}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  )
}

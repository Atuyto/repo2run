import React, { useState } from 'react'
import { ChevronDown, ChevronRight, Play, Square, RotateCcw } from 'lucide-react'
import { DockerContainer, ContainerStats } from '../types'
import { containersApi } from '../api/containers'
import { useAuth } from '../store/AuthContext'
import { useToast } from '../store/ToastContext'
import ContainerCard from './ContainerCard'

interface Props {
  name: string
  containers: DockerContainer[]
  stats: Record<string, ContainerStats>
  onRefresh: () => void
  onEdit?: () => void
}

export default function ContainerGroup({ name, containers, stats, onRefresh, onEdit }: Props) {
  const { isAdmin } = useAuth()
  const { toast } = useToast()
  const [expanded, setExpanded] = useState(true)
  const [busy, setBusy] = useState(false)

  const runningCount = containers.filter((c) => c.State === 'running').length
  const total = containers.length
  const allRunning = runningCount === total
  const allStopped = runningCount === 0

  const bulkAction = async (action: 'start' | 'stop' | 'restart') => {
    setBusy(true)
    try {
      const targets =
        action === 'start'
          ? containers.filter((c) => c.State !== 'running')
          : containers.filter((c) => c.State === 'running')

      await Promise.all(
        targets.map((c) =>
          action === 'start'
            ? containersApi.start(c.Id)
            : action === 'stop'
            ? containersApi.stop(c.Id)
            : containersApi.restart(c.Id)
        )
      )
      const label = action === 'start' ? 'démarrés' : action === 'stop' ? 'arrêtés' : 'redémarrés'
      toast(`Groupe "${name}" — ${targets.length} container(s) ${label}`, 'success')
      onRefresh()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      {/* Group header */}
      <div
        className="flex items-center gap-3 px-4 py-3 bg-gray-50 border-b border-gray-200 cursor-pointer select-none hover:bg-gray-100 transition-colors"
        onClick={() => setExpanded((v) => !v)}
      >
        {/* Expand toggle */}
        <span className="text-gray-400">
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </span>

        {/* Project name */}
        <span className="font-semibold text-gray-800 text-sm">{name}</span>

        {/* Running badge */}
        <span
          className={`text-xs font-medium px-2 py-0.5 rounded-full ${
            allRunning
              ? 'bg-emerald-100 text-emerald-700'
              : allStopped
              ? 'bg-gray-200 text-gray-600'
              : 'bg-amber-100 text-amber-700'
          }`}
        >
          {runningCount}/{total} en cours
        </span>

        {/* Spacer */}
        <span className="flex-1" />

        {/* Bulk actions — stop propagation so click doesn't toggle expand */}
        {isAdmin && onEdit && (
          <button
            onClick={(e) => { e.stopPropagation(); onEdit() }}
            className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-violet-50 text-violet-700 hover:bg-violet-100 transition-colors font-medium"
          >
            ✏️ Modifier
          </button>
        )}
        {isAdmin && (
          <div
            className="flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {!allRunning && (
              <button
                onClick={() => bulkAction('start')}
                disabled={busy}
                title="Démarrer tous"
                className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors font-medium disabled:opacity-50"
              >
                <Play size={12} /> Tout démarrer
              </button>
            )}
            {!allStopped && (
              <>
                <button
                  onClick={() => bulkAction('restart')}
                  disabled={busy}
                  title="Redémarrer tous"
                  className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors font-medium disabled:opacity-50"
                >
                  <RotateCcw size={12} /> Restart
                </button>
                <button
                  onClick={() => bulkAction('stop')}
                  disabled={busy}
                  title="Arrêter tous"
                  className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 transition-colors font-medium disabled:opacity-50"
                >
                  <Square size={12} /> Tout arrêter
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Container cards */}
      {expanded && (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {containers.map((c) => (
            <ContainerCard
              key={c.Id}
              container={c}
              stats={stats[c.Id]}
              onRefresh={onRefresh}
            />
          ))}
        </div>
      )}
    </div>
  )
}

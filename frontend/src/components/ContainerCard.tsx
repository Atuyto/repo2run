import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, Square, RotateCcw, Trash2, ExternalLink, ScrollText } from 'lucide-react'
import { DockerContainer, ContainerStats } from '../types'
import { containersApi } from '../api/containers'
import { useAuth } from '../store/AuthContext'
import { useToast } from '../store/ToastContext'
import StatusBadge from './StatusBadge'
import StatBar from './StatBar'
import PortBadge from './PortBadge'
import LogDrawer from './LogDrawer'

interface Props {
  container: DockerContainer
  stats?: ContainerStats
  onRefresh: () => void
}

export default function ContainerCard({ container, stats, onRefresh }: Props) {
  const { isAdmin } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [showLogs, setShowLogs] = useState(false)

  const name = container.Names[0]?.replace(/^\//, '') ?? container.Id.slice(0, 12)
  const isRunning = container.State === 'running' || container.State === 'restarting'

  const action = async (fn: () => Promise<void>, successMsg: string) => {
    try {
      await fn()
      toast(successMsg, 'success')
      onRefresh()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    }
  }

  return (
    <div className="bg-white rounded-md border border-zinc-200 p-4 flex flex-col gap-3 hover:border-zinc-300 transition-colors">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3
            className="font-semibold text-gray-900 truncate cursor-pointer hover:text-blue-600 transition-colors"
            onClick={() => navigate(`/containers/${container.Id}`)}
          >
            {name}
          </h3>
          <p className="text-xs text-gray-500 truncate mt-0.5">{container.Image}</p>
        </div>
        <StatusBadge state={container.State} status={container.Status} />
      </div>

      {/* Stats bars (only for running containers) */}
      {isRunning && stats && (
        <div className="space-y-1.5">
          <StatBar label="CPU" value={stats.cpuPercent} unit="%" color="blue" />
          <StatBar label="Mém" value={stats.memPercent} unit="%" color="purple" />
        </div>
      )}

      {/* Ports */}
      {(container.Ports ?? []).filter((p) => p.PublicPort).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {(container.Ports ?? []).filter((p) => p.PublicPort).map((p, i) => (
            <PortBadge key={i} port={p} />
          ))}
        </div>
      )}

      {/* Actions */}
      {isAdmin && (
        <div className="flex items-center gap-1.5 pt-1 border-t border-gray-100">
          {!isRunning ? (
            <button
              onClick={() => action(() => containersApi.start(container.Id), `${name} démarré`)}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors font-medium"
            >
              <Play size={12} /> Démarrer
            </button>
          ) : (
            <>
              <button
                onClick={() => action(() => containersApi.stop(container.Id), `${name} arrêté`)}
                className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 transition-colors font-medium"
              >
                <Square size={12} /> Arrêter
              </button>
              <button
                onClick={() => action(() => containersApi.restart(container.Id), `${name} redémarré`)}
                className="flex items-center gap-1 px-2 py-1 text-xs rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors font-medium"
              >
                <RotateCcw size={12} /> Restart
              </button>
            </>
          )}
          <button
            onClick={() => navigate(`/containers/${container.Id}`)}
            className="ml-auto p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            title="Détails"
          >
            <ExternalLink size={14} />
          </button>
          <button
            onClick={() => setShowLogs(true)}
            className="p-1.5 text-gray-400 hover:text-violet-600 hover:bg-violet-50 rounded-lg transition-colors"
            title="Voir les logs"
          >
            <ScrollText size={14} />
          </button>
          <button
            onClick={() =>
              action(async () => {
                await containersApi.remove(container.Id)
              }, `${name} supprimé`)
            }
            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title="Supprimer"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}

      {showLogs && (
        <LogDrawer
          containerId={container.Id}
          containerName={name}
          onClose={() => setShowLogs(false)}
        />
      )}
    </div>
  )
}

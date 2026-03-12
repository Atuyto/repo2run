import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Play, Square, RotateCcw, Trash2 } from 'lucide-react'
import { containersApi } from '../api/containers'
import { useDockerSocket } from '../store/SocketContext'
import { useAuth } from '../store/AuthContext'
import { useToast } from '../store/ToastContext'
import StatusBadge from '../components/StatusBadge'
import StatBar from '../components/StatBar'
import PortBadge from '../components/PortBadge'
import LogViewer from '../components/LogViewer'
import ConfirmModal from '../components/ConfirmModal'

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

export default function ContainerDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const { toast } = useToast()
  const { stats } = useDockerSocket()

  const [info, setInfo] = useState<any>(null)
  const [logs, setLogs] = useState<string[]>([])
  const [tail, setTail] = useState(200)
  const [logsLoading, setLogsLoading] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const fetchInfo = useCallback(async () => {
    if (!id) return
    try {
      const data = await containersApi.inspect(id)
      setInfo(data)
    } catch {
      navigate('/')
    }
  }, [id, navigate])

  const fetchLogs = useCallback(async () => {
    if (!id) return
    setLogsLoading(true)
    try {
      const lines = await containersApi.logs(id, tail)
      setLogs(lines)
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setLogsLoading(false)
    }
  }, [id, tail, toast])

  useEffect(() => { fetchInfo() }, [fetchInfo])
  useEffect(() => { fetchLogs() }, [fetchLogs])

  const action = async (fn: () => Promise<void>, msg: string) => {
    try {
      await fn()
      toast(msg, 'success')
      await fetchInfo()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    }
  }

  if (!info) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-64" />
          <div className="h-40 bg-gray-100 rounded-xl" />
        </div>
      </div>
    )
  }

  const name = info.Name?.replace(/^\//, '') ?? id
  const state = info.State?.Status ?? 'unknown'
  const isRunning = state === 'running'
  const containerStats = id ? stats[id] : undefined

  const exposedPorts = Object.entries(info.HostConfig?.PortBindings ?? {}).map(([key, bindings]: any) => {
    const [containerPort, proto] = key.split('/')
    const hostPort = bindings?.[0]?.HostPort
    return { PrivatePort: Number(containerPort), PublicPort: hostPort ? Number(hostPort) : undefined, Type: proto }
  })

  return (
    <div className="p-6 space-y-6">
      {/* Back + header */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => navigate('/')}
          className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors mt-0.5"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-gray-900">{name}</h1>
            <StatusBadge state={state} status={info.State?.Status} />
          </div>
          <p className="text-sm text-gray-500 mt-1 font-mono">{info.Config?.Image}</p>
        </div>

        {/* Actions */}
        {isAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            {!isRunning ? (
              <button
                onClick={() => action(() => containersApi.start(id!), `${name} démarré`)}
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors"
              >
                <Play size={14} /> Démarrer
              </button>
            ) : (
              <>
                <button
                  onClick={() => action(() => containersApi.stop(id!), `${name} arrêté`)}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-orange-500 hover:bg-orange-600 text-white rounded-lg transition-colors"
                >
                  <Square size={14} /> Arrêter
                </button>
                <button
                  onClick={() => action(() => containersApi.restart(id!), `${name} redémarré`)}
                  className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors"
                >
                  <RotateCcw size={14} /> Restart
                </button>
              </>
            )}
            <button
              onClick={() => setConfirmRemove(true)}
              className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-red-50 hover:bg-red-100 text-red-700 rounded-lg transition-colors"
            >
              <Trash2 size={14} /> Supprimer
            </button>
          </div>
        )}
      </div>

      {/* Stats grid */}
      {isRunning && containerStats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'CPU', value: `${containerStats.cpuPercent.toFixed(1)}%`, sub: <StatBar label="" value={containerStats.cpuPercent} color="blue" />, },
            { label: 'Mémoire', value: `${containerStats.memPercent.toFixed(1)}%`, sub: <StatBar label="" value={containerStats.memPercent} color="purple" /> },
            { label: 'Mém (usage)', value: formatBytes(containerStats.memUsage), sub: <span className="text-xs text-gray-400">/ {formatBytes(containerStats.memLimit)}</span> },
            { label: 'Réseau', value: `↓ ${formatBytes(containerStats.netRx)}`, sub: <span className="text-xs text-gray-400">↑ {formatBytes(containerStats.netTx)}</span> },
          ].map(({ label, value, sub }) => (
            <div key={label} className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500 font-medium">{label}</p>
              <p className="text-xl font-bold text-gray-900 mt-1">{value}</p>
              <div className="mt-2">{sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Ports */}
      {exposedPorts.filter((p) => p.PublicPort).length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">Ports exposés</h2>
          <div className="flex flex-wrap gap-2">
            {exposedPorts.filter((p) => p.PublicPort).map((p, i) => (
              <PortBadge key={i} port={p as any} />
            ))}
          </div>
        </div>
      )}

      {/* Env vars */}
      {info.Config?.Env && info.Config.Env.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">Variables d'environnement</h2>
          <div className="space-y-1 font-mono text-xs">
            {info.Config.Env.map((e: string, i: number) => (
              <div key={i} className="flex gap-2 text-gray-700">
                <span className="text-blue-700 font-medium">{e.split('=')[0]}</span>
                <span className="text-gray-400">=</span>
                <span className="text-gray-600 truncate">{e.split('=').slice(1).join('=')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Logs */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ height: 520 }}>
        <div className="px-4 py-3 border-b border-gray-100 flex items-center">
          <h2 className="text-sm font-semibold text-gray-800">Logs</h2>
        </div>
        <div className="h-full" style={{ height: 'calc(100% - 45px)' }}>
          <LogViewer
            lines={logs}
            loading={logsLoading}
            onRefresh={fetchLogs}
            onTailChange={setTail}
            tail={tail}
          />
        </div>
      </div>

      {confirmRemove && (
        <ConfirmModal
          title="Supprimer le container ?"
          message={`Le container "${name}" sera définitivement supprimé (--force).`}
          confirmLabel="Supprimer"
          danger
          onConfirm={async () => {
            setConfirmRemove(false)
            await action(() => containersApi.remove(id!), `${name} supprimé`)
            navigate('/')
          }}
          onCancel={() => setConfirmRemove(false)}
        />
      )}
    </div>
  )
}

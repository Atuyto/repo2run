import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, RefreshCw, Search } from 'lucide-react'
import { DockerContainer } from '../types'
import { containersApi } from '../api/containers'
import { useDockerSocket } from '../store/SocketContext'
import ContainerCard from '../components/ContainerCard'
import ContainerGroup from '../components/ContainerGroup'

type Filter = 'all' | 'running' | 'stopped'

export default function Dashboard() {
  const navigate = useNavigate()
  const { containers: liveContainers, stats } = useDockerSocket()
  const [localContainers, setLocalContainers] = useState<DockerContainer[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')

  const fetchContainers = useCallback(async () => {
    setLoading(true)
    try {
      const data = await containersApi.list()
      setLocalContainers(data)
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load
  useEffect(() => { fetchContainers() }, [fetchContainers])

  // Merge live socket data
  const containers = liveContainers.length > 0 ? liveContainers : localContainers

  const filtered = containers.filter((c) => {
    const name = c.Names[0]?.replace(/^\//, '') ?? ''
    const matchSearch = name.toLowerCase().includes(search.toLowerCase()) ||
      c.Image.toLowerCase().includes(search.toLowerCase())
    const matchFilter =
      filter === 'all' ||
      (filter === 'running' && c.State === 'running') ||
      (filter === 'stopped' && c.State !== 'running')
    return matchSearch && matchFilter
  })

  const runningCount = containers.filter((c) => c.State === 'running').length
  const stoppedCount = containers.filter((c) => c.State !== 'running').length

  // Group by Docker Compose project label
  const groups = React.useMemo(() => {
    const map = new Map<string, DockerContainer[]>()
    const standalone: DockerContainer[] = []
    for (const c of filtered) {
      const project = c.Labels?.['com.docker.compose.project']
      if (project) {
        if (!map.has(project)) map.set(project, [])
        map.get(project)!.push(c)
      } else {
        standalone.push(c)
      }
    }
    return { groups: Array.from(map.entries()), standalone }
  }, [filtered])

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-1">
            {runningCount} en cours · {stoppedCount} arrêtés · {containers.length} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchContainers}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Rafraîchir"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={() => navigate('/containers/new')}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Plus size={16} />
            Créer un container
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-6">
        <div>
          <p className="text-2xl font-bold text-gray-900">{containers.length}</p>
          <p className="text-xs text-gray-400 mt-0.5">Total</p>
        </div>
        <div className="w-px h-8 bg-gray-200" />
        <div>
          <p className="text-2xl font-bold text-emerald-600">{runningCount}</p>
          <p className="text-xs text-gray-400 mt-0.5">En cours</p>
        </div>
        <div className="w-px h-8 bg-gray-200" />
        <div>
          <p className="text-2xl font-bold text-gray-400">{stoppedCount}</p>
          <p className="text-xs text-gray-400 mt-0.5">Arrêtés</p>
        </div>
      </div>

      {/* Filters + search */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher…"
            className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          />
        </div>
        <div className="flex bg-gray-100 rounded-lg p-1">
          {(['all', 'running', 'stopped'] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                filter === f ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {f === 'all' ? 'Tous' : f === 'running' ? 'En cours' : 'Arrêtés'}
            </button>
          ))}
        </div>
      </div>

      {/* Container grid */}
      {loading && localContainers.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-4 h-40 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
              <div className="h-3 bg-gray-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg font-medium">Aucun container trouvé</p>
          <p className="text-sm mt-1">
            {containers.length === 0
              ? 'Créez votre premier container en cliquant sur "Créer un container"'
              : 'Modifiez vos filtres de recherche'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Grouped by Compose project */}
          {groups.groups.map(([project, members]) => (
            <ContainerGroup
              key={project}
              name={project}
              containers={members}
              stats={stats}
              onRefresh={fetchContainers}
              onEdit={() => navigate(`/containers/new?project=${encodeURIComponent(project)}`)}
            />
          ))}

          {/* Standalone containers (no compose project) */}
          {groups.standalone.length > 0 && (
            <div>
              {groups.groups.length > 0 && (
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Containers indépendants</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {groups.standalone.map((c) => (
                  <ContainerCard
                    key={c.Id}
                    container={c}
                    stats={stats[c.Id]}
                    onRefresh={fetchContainers}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

import React, { useCallback, useEffect, useState } from 'react'
import { Download, Trash2, RefreshCw } from 'lucide-react'
import { DockerImage } from '../types'
import { imagesApi } from '../api/images'
import { useAuth } from '../store/AuthContext'
import { useToast } from '../store/ToastContext'
import ConfirmModal from '../components/ConfirmModal'

function formatBytes(bytes: number) {
  const gb = bytes / 1e9
  if (gb >= 1) return `${gb.toFixed(2)} GB`
  return `${(bytes / 1e6).toFixed(0)} MB`
}

function formatDate(ts: number) {
  return new Date(ts * 1000).toLocaleDateString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  })
}

export default function Images() {
  const { isAdmin } = useAuth()
  const { toast } = useToast()

  const [images, setImages] = useState<DockerImage[]>([])
  const [loading, setLoading] = useState(true)
  const [pullImage, setPullImage] = useState('')
  const [pulling, setPulling] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DockerImage | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    try {
      setImages(await imagesApi.list())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const handlePull = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pullImage.trim()) return
    setPulling(true)
    try {
      const res = await imagesApi.pull(pullImage.trim())
      toast(res.message, 'success')
      setPullImage('')
      await fetch()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setPulling(false)
    }
  }

  const handleDelete = async (img: DockerImage) => {
    try {
      await imagesApi.remove(img.Id)
      toast('Image supprimée', 'success')
      await fetch()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Images Docker</h1>
          <p className="text-sm text-gray-500 mt-1">{images.length} image{images.length !== 1 ? 's' : ''} disponible{images.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={fetch}
          className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Pull form */}
      {isAdmin && (
        <form onSubmit={handlePull} className="flex gap-3">
          <input
            type="text"
            value={pullImage}
            onChange={(e) => setPullImage(e.target.value)}
            placeholder="nginx:alpine, postgres:17, redis:latest…"
            className="input flex-1"
          />
          <button
            type="submit"
            disabled={pulling || !pullImage.trim()}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors shrink-0"
          >
            <Download size={16} />
            {pulling ? 'Download…' : 'Pull'}
          </button>
        </form>
      )}

      {/* Images table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Image</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Tags</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Taille</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Créée</th>
              {isAdmin && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && images.length === 0 ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i}>
                  {Array.from({ length: isAdmin ? 5 : 4 }).map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-gray-100 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : images.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 5 : 4} className="text-center py-10 text-gray-400 text-sm">
                  Aucune image locale
                </td>
              </tr>
            ) : (
              images.map((img) => {
                const tags = img.RepoTags?.filter((t) => t !== '<none>:<none>') ?? []
                return (
                  <tr key={img.Id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">
                      {img.Id.replace('sha256:', '').slice(0, 12)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {tags.length === 0 ? (
                          <span className="text-gray-400 italic text-xs">none</span>
                        ) : (
                          tags.map((tag) => (
                            <span key={tag} className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full text-xs font-mono">
                              {tag}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-gray-600 font-mono text-xs">
                      {formatBytes(img.Size)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-500 text-xs">
                      {formatDate(img.Created)}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setDeleteTarget(img)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Supprimer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {deleteTarget && (
        <ConfirmModal
          title="Supprimer l'image ?"
          message={`L'image "${(deleteTarget.RepoTags?.[0] ?? deleteTarget.Id.slice(0, 20))}" sera supprimée.`}
          confirmLabel="Supprimer"
          danger
          onConfirm={() => handleDelete(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  )
}

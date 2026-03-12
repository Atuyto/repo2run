import React, { useCallback, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { containersApi } from '../api/containers'
import { useToast } from '../store/ToastContext'
import LogViewer from './LogViewer'

interface Props {
  containerId: string
  containerName: string
  onClose: () => void
}

export default function LogDrawer({ containerId, containerName, onClose }: Props) {
  const { toast } = useToast()
  const [lines, setLines] = useState<string[]>([])
  const [tail, setTail] = useState(200)
  const [loading, setLoading] = useState(false)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const data = await containersApi.logs(containerId, tail)
      setLines(data)
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [containerId, tail, toast])

  useEffect(() => { fetchLogs() }, [fetchLogs])

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-40 transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed right-0 top-0 h-full w-full max-w-3xl z-50 flex flex-col bg-gray-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-gray-900 border-b border-gray-700 shrink-0">
          <div>
            <p className="text-xs text-gray-500 font-mono uppercase tracking-wide">Logs</p>
            <h2 className="text-white font-semibold text-sm mt-0.5">{containerName}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Log viewer fills remaining height */}
        <div className="flex-1 flex flex-col min-h-0">
          <LogViewer
            lines={lines}
            loading={loading}
            onRefresh={fetchLogs}
            tail={tail}
            onTailChange={(n) => setTail(n)}
          />
        </div>
      </div>
    </>
  )
}

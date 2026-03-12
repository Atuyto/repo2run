import React, { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PackagePlus, UploadCloud } from 'lucide-react'
import { useAuth } from '../store/AuthContext'
import { useToast } from '../store/ToastContext'

type BuildStatus = 'idle' | 'uploading' | 'building' | 'done' | 'error'

export default function BuildImage() {
  const { token } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const fileRef = useRef<HTMLInputElement>(null)
  const logEndRef = useRef<HTMLDivElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [imageName, setImageName] = useState('')
  const [tag, setTag] = useState('latest')
  const [javaVersion, setJavaVersion] = useState('21')
  const [status, setStatus] = useState<BuildStatus>('idle')
  const [logs, setLogs] = useState<string[]>([])
  const [fullTag, setFullTag] = useState('')

  const addLog = (line: string) => {
    setLogs((prev) => {
      const next = [...prev, line]
      // scroll after state flush
      setTimeout(() => logEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 20)
      return next
    })
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f?.name.endsWith('.jar')) setFile(f)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file || !imageName.trim()) return

    setLogs([])
    setFullTag('')
    setStatus('uploading')

    const form = new FormData()
    form.append('file', file)
    form.append('imageName', imageName.trim().toLowerCase())
    form.append('tag', tag.trim() || 'latest')
    form.append('javaVersion', javaVersion)

    let buildId: string
    let builtTag: string

    try {
      const res = await fetch('/api/build/jar', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      })
      const data = await res.json()
      if (!res.ok) {
        setStatus('error')
        toast(data.error, 'error')
        addLog(`❌ ${data.error}`)
      }
      buildId = data.buildId
      builtTag = data.fullTag
      setFullTag(builtTag)
    } catch (err: any) {
      setStatus('error')
      addLog(`❌ ${err.message}`)
      return
    }

    setStatus('building')
    addLog(`🔨 Build démarré — image cible : ${builtTag}`)

    // Stream SSE using fetch (supports auth header, unlike EventSource)
    try {
      const sseRes = await fetch(`/api/build/${buildId}/logs`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!sseRes.body) throw new Error('Pas de flux SSE')

      const reader = sseRes.body.getReader()
      const dec = new TextDecoder()
      let buf = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        const parts = buf.split('\n\n')
        buf = parts.pop() ?? ''
        for (const part of parts) {
          const m = part.match(/^event: (\w+)\ndata: (.+)$/s)
          if (!m) continue
          const [, event, rawData] = m
          const payload: string = JSON.parse(rawData)
          if (event === 'log') addLog(payload)
          else if (event === 'done') {
            setStatus('done')
            addLog(`✅ ${payload}`)
            toast(`Image ${builtTag} prête`, 'success')
          } else if (event === 'error') {
            setStatus('error')
            addLog(`❌ ${payload}`)
            toast(payload, 'error')
          }
        }
      }
    } catch (err: any) {
      setStatus('error')
      addLog(`❌ Erreur de streaming : ${err.message}`)
    }
  }

  const busy = status === 'uploading' || status === 'building'

  const statusLabel: Record<BuildStatus, string> = {
    idle: '',
    uploading: 'Upload en cours…',
    building: 'Build en cours…',
    done: '✅ Succès',
    error: '❌ Erreur',
  }

  const statusColor: Record<BuildStatus, string> = {
    idle: 'text-gray-400',
    uploading: 'text-blue-400',
    building: 'text-yellow-400',
    done: 'text-emerald-400',
    error: 'text-red-400',
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <PackagePlus size={24} className="text-blue-600" />
          Build d'image
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Uploadez votre <code className="bg-gray-100 px-1 rounded">.jar</code> Spring Boot — Repo2Run génère le
          Dockerfile et build l'image Docker automatiquement.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5"
      >
        {/* File dropzone */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Fichier .jar</label>
          <div
            className="border-2 border-dashed border-gray-300 rounded-xl p-8 flex flex-col items-center gap-2 cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-colors"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            <UploadCloud size={36} className={file ? 'text-blue-500' : 'text-gray-400'} />
            {file ? (
              <div className="text-center">
                <p className="text-sm font-semibold text-gray-800">{file.name}</p>
                <p className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(1)} Mo</p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-sm text-gray-600">Cliquez ou glissez votre <strong>.jar</strong> ici</p>
                <p className="text-xs text-gray-400 mt-0.5">200 Mo max</p>
              </div>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".jar"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>

        {/* Image name + tag */}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nom de l'image
            </label>
            <input
              type="text"
              value={imageName}
              onChange={(e) => setImageName(e.target.value.toLowerCase().replace(/[^a-z0-9._/-]/g, ''))}
              placeholder="mon-api"
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tag</label>
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="latest"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Java version */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Version Java</label>
          <select
            value={javaVersion}
            onChange={(e) => setJavaVersion(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="17">Java 17 (LTS)</option>
            <option value="21">Java 21 (LTS)</option>
            <option value="23">Java 23</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={!file || !imageName.trim() || busy}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl transition-colors"
        >
          {busy ? statusLabel[status] : 'Lancer le build'}
        </button>
      </form>

      {/* Build log terminal */}
      {logs.length > 0 && (
        <div className="mt-5 bg-gray-950 rounded-2xl border border-gray-700 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-700 bg-gray-900">
            <span className={`text-xs font-semibold ${statusColor[status]}`}>
              {statusLabel[status]}
            </span>
            {status === 'done' && fullTag && (
              <button
                onClick={() => navigate('/containers/new')}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 rounded-lg transition-colors font-medium"
              >
                Déployer {fullTag} →
              </button>
            )}
          </div>
          <pre className="text-xs text-gray-300 font-mono p-4 max-h-96 overflow-y-auto whitespace-pre-wrap leading-relaxed">
            {logs.join('\n')}
            <div ref={logEndRef} />
          </pre>
        </div>
      )}
    </div>
  )
}

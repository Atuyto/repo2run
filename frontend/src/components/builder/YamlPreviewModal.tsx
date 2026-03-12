interface Props {
  yaml: string
  projectName: string
  onClose: () => void
}

export function YamlPreviewModal({ yaml, projectName, onClose }: Props) {
  function download() {
    const blob = new Blob([yaml], { type: 'text/yaml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'docker-compose.yml'
    a.click()
    URL.revokeObjectURL(url)
  }

  function copy() {
    navigator.clipboard.writeText(yaml).catch(() => {})
  }

  return (
    <div
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, background: '#000c', zIndex: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div style={{
        background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12,
        width: '80vw', maxWidth: 860, maxHeight: '85vh',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 8px 48px #0008',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #1e293b' }}>
          <div>
            <span style={{ fontWeight: 700, color: '#f1f5f9', fontSize: 16 }}>docker-compose.yml</span>
            <span style={{ color: '#64748b', fontSize: 13, marginLeft: 10 }}>{projectName}</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={copy} style={{
              background: '#1e293b', border: '1px solid #334155', borderRadius: 6,
              color: '#94a3b8', padding: '6px 14px', fontSize: 12, cursor: 'pointer',
            }}>📋 Copier</button>
            <button onClick={download} style={{
              background: '#1e3a5f', border: '1px solid #1d4ed8', borderRadius: 6,
              color: '#93c5fd', padding: '6px 14px', fontSize: 12, cursor: 'pointer',
            }}>⬇ Télécharger</button>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 20 }}>✕</button>
          </div>
        </div>
        <pre style={{
          flex: 1, overflowY: 'auto', margin: 0, padding: 20,
          fontFamily: '"Fira Code", "Cascadia Code", monospace', fontSize: 13, lineHeight: 1.6,
          color: '#a3e635', background: 'transparent', whiteSpace: 'pre',
        }}>
          {yaml}
        </pre>
      </div>
    </div>
  )
}

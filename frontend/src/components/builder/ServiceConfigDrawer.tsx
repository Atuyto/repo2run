import { useState, useRef } from 'react'
import type { ServiceBlock, BuilderPortMapping, BuilderEnvVar, BuilderVolume, ArtifactInfo } from '../../types'

interface Props {
  block: ServiceBlock
  onUpdate: (updated: ServiceBlock) => void
  onClose: () => void
  onDelete: () => void
  catalogColor: string
  catalogIcon: string
  suggestsArtifact?: boolean
  artifactType?: string
}

type Tab = 'general' | 'ports' | 'env' | 'volumes'

const inputStyle: React.CSSProperties = {
  background: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 6,
  color: '#f1f5f9',
  padding: '6px 10px',
  fontSize: 13,
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
}

const addBtnStyle: React.CSSProperties = {
  background: '#1e293b',
  border: '1px solid #334155',
  borderRadius: 6,
  color: '#94a3b8',
  padding: '4px 12px',
  fontSize: 12,
  cursor: 'pointer',
}

export function ServiceConfigDrawer({ block, onUpdate, onClose, onDelete, catalogColor, catalogIcon, suggestsArtifact, artifactType }: Props) {
  const [tab, setTab] = useState<Tab>('general')
  const fileRef = useRef<HTMLInputElement>(null)

  function upd(partial: Partial<ServiceBlock>) {
    onUpdate({ ...block, ...partial })
  }

  // ─── Ports ───────────────────────────────────────────────
  function addPort() {
    upd({ ports: [...block.ports, { host: 8080, container: 8080, protocol: 'tcp' }] })
  }
  function updatePort(i: number, p: Partial<BuilderPortMapping>) {
    const next = block.ports.map((x, idx) => idx === i ? { ...x, ...p } : x)
    upd({ ports: next })
  }
  function removePort(i: number) { upd({ ports: block.ports.filter((_, idx) => idx !== i) }) }

  // ─── Env vars ────────────────────────────────────────────
  function addEnv() { upd({ envVars: [...block.envVars, { key: '', value: '' }] }) }
  function updateEnv(i: number, e: Partial<BuilderEnvVar>) {
    const next = block.envVars.map((x, idx) => idx === i ? { ...x, ...e } : x)
    upd({ envVars: next })
  }
  function removeEnv(i: number) { upd({ envVars: block.envVars.filter((_, idx) => idx !== i) }) }

  // ─── Volumes ─────────────────────────────────────────────
  function addVolume() { upd({ volumes: [...block.volumes, { host: '', container: '' }] }) }
  function updateVolume(i: number, v: Partial<BuilderVolume>) {
    const next = block.volumes.map((x, idx) => idx === i ? { ...x, ...v } : x)
    upd({ volumes: next })
  }
  function removeVolume(i: number) { upd({ volumes: block.volumes.filter((_, idx) => idx !== i) }) }

  // ─── Artifact ─────────────────────────────────────────────
  function handleArtifactDrop(files: FileList | null) {
    if (!files || files.length === 0) return
    const file = files[0]
    const javaVersion = /\.jar$/i.test(file.name) ? '21' : undefined
    const info: ArtifactInfo = { fileName: file.name, fileObject: file, javaVersion }
    let newImage: string
    if (/\.jar$/i.test(file.name)) {
      newImage = `eclipse-temurin:${javaVersion}-jre-alpine`
    } else if (/\.(py|zip)$/i.test(file.name) && artifactType === 'py') {
      newImage = 'python:3.12-alpine'
    } else {
      newImage = 'node:20-alpine'
    }
    upd({ artifact: info, image: newImage })
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'general', label: 'Général' },
    { key: 'ports', label: `Ports (${block.ports.length})` },
    { key: 'env', label: `Env (${block.envVars.length})` },
    { key: 'volumes', label: `Volumes (${block.volumes.length})` },
  ]

  return (
    <div style={{
      position: 'absolute',
      right: 0, top: 0, bottom: 0,
      width: 360,
      background: '#0f172a',
      borderLeft: '1px solid #1e293b',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 10,
      boxShadow: '-4px 0 24px #0008',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderBottom: '1px solid #1e293b' }}>
        <span style={{
          width: 36, height: 36, borderRadius: 8,
          background: catalogColor + '22', border: `1px solid ${catalogColor}44`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
        }}>{catalogIcon}</span>
        <input
          value={block.name}
          onChange={e => upd({ name: e.target.value })}
          placeholder="Nom du service"
          style={{ ...inputStyle, fontWeight: 700, fontSize: 15, flex: 1 }}
        />
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 20 }}>✕</button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #1e293b' }}>
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              flex: 1, padding: '8px 0', fontSize: 12, fontWeight: tab === t.key ? 700 : 400,
              background: 'none', border: 'none', borderBottom: tab === t.key ? `2px solid ${catalogColor}` : '2px solid transparent',
              color: tab === t.key ? '#f1f5f9' : '#64748b', cursor: 'pointer',
            }}
          >{t.label}</button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>

        {tab === 'general' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ fontSize: 12, color: '#94a3b8' }}>Image Docker
              <input value={block.image} onChange={e => upd({ image: e.target.value })}
                placeholder="nginx:alpine" style={{ ...inputStyle, marginTop: 4 }} disabled={!!block.artifact} />
            </label>
            <label style={{ fontSize: 12, color: '#94a3b8' }}>Politique de redémarrage
              <select value={block.restartPolicy} onChange={e => upd({ restartPolicy: e.target.value as ServiceBlock['restartPolicy'] })}
                style={{ ...inputStyle, marginTop: 4 }}>
                <option value="no">Non</option>
                <option value="always">Toujours</option>
                <option value="unless-stopped">Sauf arrêt manuel</option>
                <option value="on-failure">En cas d'echec</option>
              </select>
            </label>

            {/* Artifact drop zone */}
            {suggestsArtifact && (
              <div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>
                  {artifactType === 'jar' ? 'Fichier JAR (optionnel)' : artifactType === 'py' ? 'Script .py ou archive .zip (optionnel)' : 'Archive ZIP (optionnel)'}
                </div>
                <div
                  onDragOver={e => { e.preventDefault(); (e.currentTarget as HTMLDivElement).style.borderColor = catalogColor }}
                  onDragLeave={e => { (e.currentTarget as HTMLDivElement).style.borderColor = '#334155' }}
                  onDrop={e => { e.preventDefault(); handleArtifactDrop(e.dataTransfer.files) }}
                  onClick={() => fileRef.current?.click()}
                  style={{
                    border: `2px dashed #334155`, borderRadius: 8, padding: 16,
                    textAlign: 'center', cursor: 'pointer', color: '#64748b', fontSize: 12,
                    transition: 'border-color 0.15s',
                  }}
                >
                  {block.artifact ? (
                    <span style={{ color: '#a3e635' }}>✅ {block.artifact.fileName}</span>
                  ) : (
                    <span>{artifactType === 'py' ? 'Glissez votre .py ou .zip ici ou cliquez' : `Glissez votre .${artifactType} ici ou cliquez`}</span>
                  )}
                </div>
                <input ref={fileRef} type="file" accept={artifactType === 'py' ? '.py,.zip' : `.${artifactType}`}
                  onChange={e => handleArtifactDrop(e.target.files)} style={{ display: 'none' }} />
                {block.artifact && artifactType === 'jar' && (
                  <label style={{ fontSize: 12, color: '#94a3b8', display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                    Java version :
                    <select value={block.artifact.javaVersion ?? '21'}
                      onChange={e => upd({ artifact: { ...block.artifact!, javaVersion: e.target.value }, image: `eclipse-temurin:${e.target.value}-jre-alpine` })}
                      style={{ ...inputStyle, width: 'auto' }}>
                      {['11', '17', '21'].map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </label>
                )}
                {block.artifact && (
                  <button onClick={() => upd({ artifact: undefined })}
                    style={{ ...addBtnStyle, marginTop: 6, color: '#f87171' }}>Supprimer l'artifact</button>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'ports' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {block.ports.map((p, i) => (
              <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="number" value={p.host} onChange={e => updatePort(i, { host: +e.target.value })}
                  placeholder="Hôte" style={{ ...inputStyle, flex: 1 }} />
                <span style={{ color: '#475569' }}>:</span>
                <input type="number" value={p.container} onChange={e => updatePort(i, { container: +e.target.value })}
                  placeholder="Container" style={{ ...inputStyle, flex: 1 }} />
                <select value={p.protocol} onChange={e => updatePort(i, { protocol: e.target.value as 'tcp' | 'udp' })}
                  style={{ ...inputStyle, width: 60 }}>
                  <option value="tcp">tcp</option>
                  <option value="udp">udp</option>
                </select>
                <button onClick={() => removePort(i)} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 16 }}>✕</button>
              </div>
            ))}
            <button onClick={addPort} style={addBtnStyle}>+ Ajouter un port</button>
          </div>
        )}

        {tab === 'env' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {block.envVars.map((e, i) => (
              <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input value={e.key} onChange={ev => updateEnv(i, { key: ev.target.value })}
                  placeholder="KEY" style={{ ...inputStyle, flex: 1 }} />
                <span style={{ color: '#475569' }}>=</span>
                <input value={e.value} onChange={ev => updateEnv(i, { value: ev.target.value })}
                  placeholder="valeur" style={{ ...inputStyle, flex: 1 }} />
                <button onClick={() => removeEnv(i)} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 16 }}>✕</button>
              </div>
            ))}
            <button onClick={addEnv} style={addBtnStyle}>+ Ajouter une variable</button>
          </div>
        )}

        {tab === 'volumes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, color: '#475569', marginBottom: 4 }}>
              Utilisez un nom (ex: <code>db-data</code>) pour un volume nommé, ou un chemin (ex: <code>./data</code>) pour un bind mount.
            </div>
            {block.volumes.map((v, i) => (
              <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input value={v.host} onChange={e => updateVolume(i, { host: e.target.value })}
                  placeholder="db-data ou ./data" style={{ ...inputStyle, flex: 1 }} />
                <span style={{ color: '#475569' }}>:</span>
                <input value={v.container} onChange={e => updateVolume(i, { container: e.target.value })}
                  placeholder="/var/lib/data" style={{ ...inputStyle, flex: 1 }} />
                <button onClick={() => removeVolume(i)} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: 16 }}>✕</button>
              </div>
            ))}
            <button onClick={addVolume} style={addBtnStyle}>+ Ajouter un volume</button>
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid #1e293b' }}>
        <button onClick={onDelete} style={{
          width: '100%', padding: '8px', background: '#7f1d1d22', border: '1px solid #7f1d1d',
          borderRadius: 6, color: '#f87171', cursor: 'pointer', fontSize: 13,
        }}>Supprimer ce service</button>
      </div>
    </div>
  )
}

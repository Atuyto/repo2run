import { useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { GitBlock } from '../../types'
import { detectRepoType, type DetectedRepoInfo } from '../../utils/detectGitRepo'

interface GitNodeData {
  block: GitBlock
  onUpdate: (block: GitBlock) => void
  onSelect: (id: string) => void
  onBrowse?: (id: string) => void
  onAutoConfig?: (gitId: string, info: DetectedRepoInfo) => void
  githubConnected?: boolean
}

export function GitNode({ data }: NodeProps) {
  const { block, onUpdate, onSelect, onBrowse, onAutoConfig, githubConnected } = data as unknown as GitNodeData
  const [detecting, setDetecting] = useState(false)

  async function handleDetect(e: React.MouseEvent) {
    e.stopPropagation()
    if (!block.repoUrl.trim()) return
    setDetecting(true)
    try {
      const info = await detectRepoType(block.repoUrl, block.pat, block.branch)
      const updated: GitBlock = {
        ...block,
        detectedType: info.type,
        detectedLabel: info.label,
        detectedPort: info.port,
        detectedDescription: info.description,
        detectedColor: info.color,
        detectedIcon: info.icon,
      }
      onUpdate(updated)
      onAutoConfig?.(block.id, info)
    } finally {
      setDetecting(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    background: '#2e1065', border: '1px solid #5b21b6', borderRadius: 4,
    color: '#ddd6fe', padding: '4px 8px', fontSize: 11, outline: 'none',
  }

  return (
    <div
      onClick={() => onSelect(block.id)}
      style={{
        border: `2px solid ${block.detectedColor ?? '#7c3aed'}`,
        borderRadius: 10,
        background: '#1e1b4b',
        color: '#c4b5fd',
        padding: '10px 14px',
        minWidth: 240,
        cursor: 'pointer',
        userSelect: 'none',
        boxShadow: `0 2px 12px ${block.detectedColor ?? '#7c3aed'}33`,
        transition: 'border-color 0.3s, box-shadow 0.3s',
      }}
    >
      {/* Source handles on all 4 sides — Git node feeds (builds) service nodes */}
      <Handle type="source" position={Position.Left}   style={{ background: '#7c3aed' }} />
      <Handle type="source" position={Position.Right}  style={{ background: '#7c3aed' }} id="right"  />
      <Handle type="source" position={Position.Top}    style={{ background: '#7c3aed' }} id="top"    />
      <Handle type="source" position={Position.Bottom} style={{ background: '#7c3aed' }} id="bottom" />

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, pointerEvents: 'none' }}>
        <span style={{ fontSize: 18 }}>🐙</span>
        <span style={{ fontWeight: 700, fontSize: 13, color: '#e9d5ff' }}>Source Git</span>
      </div>

      {githubConnected && (
        <button
          onClick={e => { e.stopPropagation(); onBrowse?.(block.id) }}
          style={{
            width: '100%', background: '#4c1d95', border: '1px solid #7c3aed',
            borderRadius: 6, color: '#ddd6fe', padding: '5px 10px',
            fontSize: 11, fontWeight: 600, cursor: 'pointer',
            marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
          }}
        >
          📂 Parcourir mes dépôts GitHub
        </button>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <input
          value={block.repoUrl}
          onChange={e => onUpdate({ ...block, repoUrl: e.target.value, detectedType: undefined })}
          onClick={e => e.stopPropagation()}
          placeholder="https://github.com/user/repo"
          style={{ ...inputStyle, width: '100%', boxSizing: 'border-box' }}
        />
        <div style={{ display: 'flex', gap: 5 }}>
          <input
            value={block.branch}
            onChange={e => onUpdate({ ...block, branch: e.target.value || 'main' })}
            onClick={e => e.stopPropagation()}
            placeholder="main"
            title="Branche"
            style={{ ...inputStyle, flex: 1 }}
          />
          <input
            type="password"
            value={block.pat ?? ''}
            onChange={e => onUpdate({ ...block, pat: e.target.value || undefined })}
            onClick={e => e.stopPropagation()}
            placeholder="PAT (privé)"
            title="Personal Access Token"
            style={{ ...inputStyle, flex: 1 }}
          />
        </div>
      </div>

      {/* Detect button — shown when URL is filled and no detection yet */}
      {block.repoUrl && !block.detectedType && (
        <button
          onClick={handleDetect}
          disabled={detecting}
          style={{
            marginTop: 8, width: '100%', background: 'transparent',
            border: '1px dashed #5b21b6', borderRadius: 6,
            color: detecting ? '#6d28d9' : '#a78bfa', padding: '4px 10px',
            fontSize: 11, cursor: detecting ? 'wait' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
          }}
        >
          {detecting ? '⏳ Détection…' : '🔍 Détecter le type de projet'}
        </button>
      )}

      {/* Detected type card */}
      {block.detectedType && block.detectedType !== 'unknown' && (
        <div
          style={{
            marginTop: 8, borderRadius: 6, padding: '6px 10px',
            background: `${block.detectedColor}18`,
            border: `1px solid ${block.detectedColor}55`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 14 }}>{block.detectedIcon}</span>
            <span style={{ fontWeight: 700, fontSize: 12, color: block.detectedColor }}>
              {block.detectedLabel}
            </span>
            <span style={{
              marginLeft: 'auto', fontSize: 10, background: `${block.detectedColor}33`,
              color: block.detectedColor, borderRadius: 10, padding: '1px 7px', whiteSpace: 'nowrap',
            }}>port {block.detectedPort}</span>
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3, lineHeight: 1.4 }}>
            {block.detectedDescription}
          </div>
          <button
            onClick={handleDetect}
            style={{
              marginTop: 5, background: 'none', border: 'none', color: '#5b21b6',
              fontSize: 10, cursor: 'pointer', padding: 0,
            }}
          >↩ Re-détecter</button>
        </div>
      )}

      {block.detectedType === 'unknown' && (
        <div style={{ marginTop: 8, fontSize: 10, color: '#f87171' }}>
          ⚠ Type non détecté — ajoutez un Dockerfile, ou un docker-compose.yml à la racine
        </div>
      )}

      {block.repoUrl && !block.detectedType && (
        <div style={{ marginTop: 6, fontSize: 10, color: '#a78bfa', opacity: 0.8 }}>
          📌 {block.branch}{block.pat ? ' 🔒' : ''}
        </div>
      )}
    </div>
  )
}

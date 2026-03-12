import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { ServiceBlock } from '../../types'

interface ServiceNodeData extends Record<string, unknown> {
  block: ServiceBlock
  color: string
  icon: string
  onSelect: (id: string) => void
}

export function ServiceNode({ data, selected }: NodeProps) {
  const d = data as ServiceNodeData
  const { block, color, icon, onSelect } = d
  return (
    <div
      onClick={() => onSelect(block.id)}
      style={{
        border: `2px solid ${selected ? '#fff' : color}`,
        borderRadius: 10,
        background: selected ? color : '#1e293b',
        color: '#f8fafc',
        padding: '10px 14px',
        minWidth: 160,
        cursor: 'pointer',
        boxShadow: selected ? `0 0 0 3px ${color}55` : '0 2px 8px #0006',
        transition: 'border 0.15s, background 0.15s',
      }}
    >
      {/* Target handle — this node is a dependency (incoming arrow) */}
      <Handle type="target" position={Position.Left} style={{ background: color }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 22 }}>{icon}</span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{block.name || '(unnamed)'}</div>
          {block.artifact ? (
            <div style={{ fontSize: 10, opacity: 0.7 }}>📦 {block.artifact.fileName}</div>
          ) : (
            <div style={{ fontSize: 10, opacity: 0.6 }}>{block.image || '—'}</div>
          )}
        </div>
      </div>

      {block.ports.length > 0 && (
        <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 3 }}>
          {block.ports.map((p, i) => (
            <span
              key={i}
              style={{
                background: '#334155',
                borderRadius: 4,
                padding: '1px 6px',
                fontSize: 10,
                color: '#94a3b8',
              }}
            >
              {p.host}:{p.container}
            </span>
          ))}
        </div>
      )}

      {/* Source handle — this node depends on someone else (outgoing arrow) */}
      <Handle type="source" position={Position.Right} style={{ background: color }} />
    </div>
  )
}

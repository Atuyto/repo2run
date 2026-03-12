import { useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { NetworkBlock } from '../../types'

interface NetworkNodeData {
  block: NetworkBlock
  onUpdate: (block: NetworkBlock) => void
  onSelect: (id: string) => void
}

const DRIVERS: NetworkBlock['driver'][] = ['bridge', 'overlay', 'host', 'none']

export function NetworkNode({ data }: NodeProps) {
  const { block, onUpdate, onSelect } = data as unknown as NetworkNodeData
  const [editing, setEditing] = useState(false)
  const [nameInput, setNameInput] = useState(block.name)

  function commitName() {
    setEditing(false)
    const safe = nameInput.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-')
    const resolved = safe || block.name
    setNameInput(resolved)
    if (resolved !== block.name) onUpdate({ ...block, name: resolved })
  }

  return (
    <div
      onClick={() => onSelect(block.id)}
      style={{
        border: '2px dashed #10b981',
        borderRadius: 10,
        background: '#022c22',
        color: '#6ee7b7',
        padding: '10px 18px',
        minWidth: 160,
        textAlign: 'center',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      {/* Handles on all 4 sides — services connect TO this node */}
      <Handle type="target" position={Position.Left}   style={{ background: '#10b981' }} />
      <Handle type="target" position={Position.Right}  style={{ background: '#10b981' }} id="right"  />
      <Handle type="target" position={Position.Top}    style={{ background: '#10b981' }} id="top"    />
      <Handle type="target" position={Position.Bottom} style={{ background: '#10b981' }} id="bottom" />

      <div style={{ fontSize: 22, marginBottom: 4, pointerEvents: 'none' }}>🌐</div>

      {editing ? (
        <input
          autoFocus
          value={nameInput}
          onChange={e => setNameInput(e.target.value)}
          onBlur={commitName}
          onKeyDown={e => {
            if (e.key === 'Enter') commitName()
            if (e.key === 'Escape') { setEditing(false); setNameInput(block.name) }
          }}
          onClick={e => e.stopPropagation()}
          style={{
            background: '#064e3b', border: '1px solid #10b981', borderRadius: 4,
            color: '#6ee7b7', padding: '2px 8px', fontSize: 13, width: 120, textAlign: 'center',
          }}
        />
      ) : (
        <div
          onDoubleClick={e => { e.stopPropagation(); setEditing(true); setNameInput(block.name) }}
          style={{ fontWeight: 700, fontSize: 14 }}
          title="Double-cliquer pour renommer"
        >
          {block.name}
        </div>
      )}

      <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <select
          value={block.driver}
          onChange={e => onUpdate({ ...block, driver: e.target.value as NetworkBlock['driver'] })}
          onClick={e => e.stopPropagation()}
          style={{
            background: '#064e3b', border: '1px solid #065f46', borderRadius: 4,
            color: '#a7f3d0', fontSize: 11, padding: '1px 4px', cursor: 'pointer',
          }}
        >
          {DRIVERS.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        {block.external && (
          <span style={{ fontSize: 10, color: '#34d399', background: '#065f46', borderRadius: 4, padding: '1px 6px' }}>ext</span>
        )}
      </div>
    </div>
  )
}

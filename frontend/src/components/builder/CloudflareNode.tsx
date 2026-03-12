import { useState } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { CloudflareBlock } from '../../types'

interface CloudflareNodeData {
  block: CloudflareBlock
  onUpdate: (block: CloudflareBlock) => void
  onSelect: (id: string) => void
}

const CF_ORANGE = '#F6821F'
const CF_DARK   = '#1c0a00'
const CF_BORDER = '#b85500'

export function CloudflareNode({ data, selected }: NodeProps) {
  const { block, onUpdate, onSelect } = data as unknown as CloudflareNodeData
  const [domainInput,     setDomainInput]     = useState(block.domain)
  const [tokenInput,      setTokenInput]       = useState(block.tunnelToken)
  const [tokenVisible,    setTokenVisible]     = useState(false)

  function commitDomain() {
    const v = domainInput.trim()
    if (v !== block.domain) onUpdate({ ...block, domain: v })
  }

  function commitToken() {
    const v = tokenInput.trim()
    if (v !== block.tunnelToken) onUpdate({ ...block, tunnelToken: v })
  }

  return (
    <div
      onClick={() => onSelect(block.id)}
      style={{
        border: `2px solid ${selected ? '#fff' : CF_BORDER}`,
        borderRadius: 10,
        background: selected ? CF_ORANGE : CF_DARK,
        color: selected ? '#fff' : '#fed7aa',
        padding: '10px 14px',
        minWidth: 220,
        cursor: 'pointer',
        boxShadow: selected ? `0 0 0 3px ${CF_ORANGE}55` : '0 2px 8px #0008',
        transition: 'border 0.15s, background 0.15s',
      }}
    >
      {/* Source handle — wire from CF node → exposed service */}
      <Handle
        type="source"
        position={Position.Right}
        style={{ background: CF_ORANGE, width: 10, height: 10 }}
      />

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        {/* Cloudflare logo-ish icon */}
        <span style={{ fontSize: 22, lineHeight: 1 }}>☁️</span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, color: selected ? '#fff' : CF_ORANGE }}>
            Edge Gateway
          </div>
          <div style={{ fontSize: 10, opacity: 0.7 }}>Cloudflare Tunnel</div>
        </div>
      </div>

      {/* Domain field */}
      <div style={{ marginBottom: 6 }}>
        <div style={{ fontSize: 10, opacity: 0.6, marginBottom: 2 }}>Domaine (informatif)</div>
        <input
          value={domainInput}
          onChange={e => setDomainInput(e.target.value)}
          onBlur={commitDomain}
          onKeyDown={e => { if (e.key === 'Enter') commitDomain() }}
          onClick={e => e.stopPropagation()}
          placeholder="mon-app.com"
          style={{
            background: '#2d1200',
            border: `1px solid ${CF_BORDER}`,
            borderRadius: 4,
            color: '#fed7aa',
            padding: '3px 8px',
            fontSize: 12,
            width: '100%',
            boxSizing: 'border-box',
          }}
        />
      </div>

      {/* Tunnel Token field */}
      <div>
        <div style={{ fontSize: 10, opacity: 0.6, marginBottom: 2 }}>Tunnel Token <span style={{ color: '#ef4444' }}>*</span></div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            type={tokenVisible ? 'text' : 'password'}
            value={tokenInput}
            onChange={e => setTokenInput(e.target.value)}
            onBlur={commitToken}
            onKeyDown={e => { if (e.key === 'Enter') commitToken() }}
            onClick={e => e.stopPropagation()}
            placeholder="eyJ…"
            style={{
              background: '#2d1200',
              border: `1px solid ${tokenInput ? '#15803d' : CF_BORDER}`,
              borderRadius: 4,
              color: tokenInput ? '#86efac' : '#fed7aa',
              padding: '3px 8px',
              fontSize: 11,
              flex: 1,
            }}
          />
          <button
            onMouseDown={e => { e.stopPropagation(); e.preventDefault(); setTokenVisible(v => !v) }}
            title={tokenVisible ? 'Masquer' : 'Afficher'}
            style={{
              background: 'none',
              border: `1px solid ${CF_BORDER}`,
              borderRadius: 4,
              color: '#fed7aa',
              cursor: 'pointer',
              padding: '2px 6px',
              fontSize: 12,
              flexShrink: 0,
            }}
          >
            {tokenVisible ? '🙈' : '👁️'}
          </button>
        </div>
        {!tokenInput && (
          <div style={{ fontSize: 10, color: '#ef4444', marginTop: 2 }}>Token requis</div>
        )}
      </div>
    </div>
  )
}

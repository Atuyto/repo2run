import { useState, useEffect, useRef } from 'react'
import { GITHUB_PAT_KEY } from './GitHubConnectModal'
import { detectRepoType, type DetectedRepoInfo } from '../../utils/detectGitRepo'

interface Repo {
  id: number
  full_name: string
  name: string
  clone_url: string
  description: string | null
  private: boolean
  language: string | null
  pushed_at: string
  owner: { login: string; avatar_url: string }
}

interface Branch {
  name: string
}

interface Props {
  pat: string
  onConfirm: (repoUrl: string, branch: string, detected: DetectedRepoInfo | null) => void
  onClose: () => void
}

const LANG_COLOR: Record<string, string> = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572a5',
  Java: '#b07219', 'C#': '#178600', PHP: '#4f5d95', Go: '#00add8',
  Rust: '#dea584', Ruby: '#701516', Swift: '#f05138', Kotlin: '#a97bff',
  Dockerfile: '#384d54',
}

export function GitRepoPickerModal({ pat, onConfirm, onClose }: Props) {
  const [repos, setRepos] = useState<Repo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Repo | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [selectedBranch, setSelectedBranch] = useState('main')
  const [branchLoading, setBranchLoading] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    searchRef.current?.focus()
    async function fetchRepos() {
      try {
        const all: Repo[] = []
        for (let page = 1; page <= 5; page++) {
          const res = await fetch(
            `https://api.github.com/user/repos?sort=pushed&per_page=100&page=${page}&type=all`,
            { headers: { Authorization: `Bearer ${pat}`, Accept: 'application/vnd.github+json' } },
          )
          if (!res.ok) throw new Error(`Erreur GitHub : ${res.status}`)
          const data: Repo[] = await res.json()
          all.push(...data)
          if (data.length < 100) break
        }
        setRepos(all)
      } catch (e: any) {
        setError(e.message)
      } finally {
        setLoading(false)
      }
    }
    fetchRepos()
  }, [pat])

  async function handleSelectRepo(repo: Repo) {
    setSelected(repo)
    setBranches([])
    setBranchLoading(true)
    try {
      const res = await fetch(
        `https://api.github.com/repos/${repo.full_name}/branches?per_page=100`,
        { headers: { Authorization: `Bearer ${pat}`, Accept: 'application/vnd.github+json' } },
      )
      const data: Branch[] = await res.json()
      setBranches(data)
      const def = data.find(b => b.name === 'main' || b.name === 'master')
      setSelectedBranch(def?.name ?? data[0]?.name ?? 'main')
    } finally {
      setBranchLoading(false)
    }
  }

  async function handleConfirm() {
    if (!selected) return
    setDetecting(true)
    const detected = await detectRepoType(selected.clone_url, pat, selectedBranch).catch(() => null)
    setDetecting(false)
    onConfirm(selected.clone_url, selectedBranch, detected)
  }

  const filtered = repos.filter(r =>
    r.full_name.toLowerCase().includes(search.toLowerCase()) ||
    (r.description ?? '').toLowerCase().includes(search.toLowerCase()),
  )

  const overlay: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000,
  }
  const card: React.CSSProperties = {
    background: '#0f172a', border: '1px solid #334155', borderRadius: 12,
    color: '#f1f5f9', boxShadow: '0 8px 40px rgba(0,0,0,0.6)',
    width: 640, maxWidth: '92vw', maxHeight: '85vh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
  }
  const inputStyle: React.CSSProperties = {
    width: '100%', background: '#1e293b', border: '1px solid #334155', borderRadius: 6,
    color: '#f1f5f9', padding: '8px 12px', fontSize: 13, boxSizing: 'border-box',
    outline: 'none',
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div style={card} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid #1e293b',
        }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>📂 Choisir un dépôt GitHub</h3>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 18 }}
          >✕</button>
        </div>

        {/* Search */}
        <div style={{ padding: '12px 20px', borderBottom: '1px solid #1e293b' }}>
          <input
            ref={searchRef}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="🔍  Rechercher un dépôt…"
            style={inputStyle}
          />
          {!loading && !error && (
            <div style={{ fontSize: 11, color: '#475569', marginTop: 6 }}>
              {filtered.length} dépôt{filtered.length !== 1 ? 's' : ''}
              {repos.length > filtered.length && ` / ${repos.length} au total`}
            </div>
          )}
        </div>

        {/* Repo list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px' }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
              ⏳ Chargement des dépôts…
            </div>
          )}
          {error && (
            <div style={{ textAlign: 'center', padding: 40, color: '#f87171' }}>❌ {error}</div>
          )}
          {!loading && !error && filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>Aucun dépôt trouvé</div>
          )}
          {!loading && !error && filtered.map(repo => {
            const isSelected = selected?.id === repo.id
            return (
              <div
                key={repo.id}
                onClick={() => handleSelectRepo(repo)}
                style={{
                  padding: '10px 12px', borderRadius: 8, marginBottom: 4,
                  cursor: 'pointer', border: `1px solid ${isSelected ? '#7c3aed' : 'transparent'}`,
                  background: isSelected ? '#1e1b4b' : '#0f172a',
                  transition: 'background 0.1s, border-color 0.1s',
                }}
                onMouseEnter={e => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = '#1e293b' }}
                onMouseLeave={e => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = '#0f172a' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img
                    src={repo.owner.avatar_url}
                    alt={repo.owner.login}
                    style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0 }}
                  />
                  <span style={{ fontWeight: 600, fontSize: 13, color: isSelected ? '#c4b5fd' : '#e2e8f0' }}>
                    {repo.full_name}
                  </span>
                  {repo.private && (
                    <span style={{
                      fontSize: 10, background: '#1e293b', border: '1px solid #334155',
                      borderRadius: 10, padding: '1px 8px', color: '#94a3b8',
                    }}>🔒 privé</span>
                  )}
                  <div style={{ flex: 1 }} />
                  {repo.language && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#94a3b8' }}>
                      <span style={{
                        width: 10, height: 10, borderRadius: '50%',
                        background: LANG_COLOR[repo.language] ?? '#64748b', flexShrink: 0,
                      }} />
                      {repo.language}
                    </span>
                  )}
                </div>
                {repo.description && (
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, marginLeft: 28, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {repo.description}
                  </div>
                )}

                {/* Branch selector — shown inline when this repo is selected */}
                {isSelected && (
                  <div style={{ marginTop: 10, marginLeft: 28, display: 'flex', alignItems: 'center', gap: 8 }} onClick={e => e.stopPropagation()}>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>Branche :</span>
                    {branchLoading ? (
                      <span style={{ fontSize: 11, color: '#64748b' }}>⏳</span>
                    ) : (
                      <select
                        value={selectedBranch}
                        onChange={e => setSelectedBranch(e.target.value)}
                        style={{
                          background: '#2e1065', border: '1px solid #5b21b6', borderRadius: 4,
                          color: '#ddd6fe', padding: '3px 8px', fontSize: 12, cursor: 'pointer',
                          outline: 'none',
                        }}
                      >
                        {branches.map(b => (
                          <option key={b.name} value={b.name}>{b.name}</option>
                        ))}
                        {branches.length === 0 && (
                          <option value={selectedBranch}>{selectedBranch}</option>
                        )}
                      </select>
                    )}
                    <span style={{ fontSize: 11, color: '#7c3aed' }}>📌 {selectedBranch}</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '12px 20px', borderTop: '1px solid #1e293b', gap: 12,
        }}>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {selected ? (
              <span style={{ color: '#a78bfa' }}>
                🐙 <strong>{selected.full_name}</strong> @ <strong>{selectedBranch}</strong>
              </span>
            ) : 'Sélectionnez un dépôt'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={onClose}
              style={{
                background: '#1e293b', border: '1px solid #334155', borderRadius: 8,
                color: '#f1f5f9', padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
              }}
            >Annuler</button>
            <button
              onClick={handleConfirm}
              disabled={!selected || branchLoading || detecting}
              style={{
                background: !selected ? '#1e293b' : '#7c3aed',
                border: `1px solid ${!selected ? '#334155' : '#a78bfa'}`,
                borderRadius: 8, color: !selected ? '#475569' : '#fff',
                padding: '8px 22px', fontSize: 13, fontWeight: 600,
                cursor: !selected ? 'not-allowed' : 'pointer',
                opacity: branchLoading || detecting ? 0.6 : 1,
              }}
            >{detecting ? '⏳ Détection…' : 'Confirmer'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

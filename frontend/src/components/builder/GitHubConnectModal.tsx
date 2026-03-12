import { useState, useEffect } from 'react'

export const GITHUB_PAT_KEY = 'repo2run_github_pat'

interface GitHubUser {
  login: string
  name: string | null
  avatar_url: string
  public_repos: number
}

interface Props {
  onClose: () => void
  onPatChange: (pat: string) => void
}

export function GitHubConnectModal({ onClose, onPatChange }: Props) {
  const [patInput, setPatInput] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'connected' | 'error'>('idle')
  const [user, setUser] = useState<GitHubUser | null>(null)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    const saved = localStorage.getItem(GITHUB_PAT_KEY)
    if (saved) verifyPat(saved, true)
  }, [])

  async function verifyPat(pat: string, silent = false) {
    if (!silent) setStatus('loading')
    try {
      const res = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${pat}`, Accept: 'application/vnd.github+json' },
      })
      if (!res.ok) {
        const msg = res.status === 401 ? 'Token invalide ou expiré' : `Erreur GitHub : ${res.status}`
        throw new Error(msg)
      }
      const data: GitHubUser = await res.json()
      setUser(data)
      setStatus('connected')
      localStorage.setItem(GITHUB_PAT_KEY, pat)
      onPatChange(pat)
    } catch (e: any) {
      if (silent) {
        localStorage.removeItem(GITHUB_PAT_KEY)
        setStatus('idle')
      } else {
        setStatus('error')
        setErrorMsg(e.message)
      }
    }
  }

  function handleDisconnect() {
    localStorage.removeItem(GITHUB_PAT_KEY)
    setUser(null)
    setStatus('idle')
    setPatInput('')
    onPatChange('')
  }

  const overlay: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000,
  }
  const card: React.CSSProperties = {
    background: '#0f172a', border: '1px solid #334155', borderRadius: 12,
    padding: 28, width: 460, color: '#f1f5f9', boxShadow: '0 8px 40px rgba(0,0,0,0.6)',
  }
  const inputStyle: React.CSSProperties = {
    width: '100%', background: '#1e293b', border: '1px solid #334155', borderRadius: 6,
    color: '#f1f5f9', padding: '8px 12px', fontSize: 13, boxSizing: 'border-box',
    marginTop: 8, outline: 'none', fontFamily: 'monospace',
  }
  const btnBase: React.CSSProperties = {
    borderRadius: 8, color: '#fff', padding: '8px 20px', fontSize: 13,
    fontWeight: 600, cursor: 'pointer',
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div style={card} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>🐙 Connecter GitHub</h3>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}
          >✕</button>
        </div>

        {status === 'connected' && user ? (
          <div>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 14,
              background: '#052e16', border: '1px solid #166534', borderRadius: 10,
              padding: '12px 16px', marginBottom: 20,
            }}>
              <img src={user.avatar_url} alt={user.login} style={{ width: 44, height: 44, borderRadius: '50%' }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{user.name || user.login}</div>
                <div style={{ fontSize: 12, color: '#86efac', marginTop: 2 }}>
                  @{user.login} · {user.public_repos} dépôts publics
                </div>
              </div>
              <span style={{
                marginLeft: 'auto', background: '#166534', color: '#86efac',
                borderRadius: 20, padding: '3px 12px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
              }}>Connecté ✓</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                onClick={handleDisconnect}
                style={{ ...btnBase, background: '#450a0a', border: '1px solid #991b1b' }}
              >Déconnecter</button>
              <button
                onClick={onClose}
                style={{ ...btnBase, background: '#1e293b', border: '1px solid #334155' }}
              >Fermer</button>
            </div>
          </div>
        ) : (
          <div>
            <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 16px', lineHeight: 1.6 }}>
              Créez un{' '}
              <a
                href="https://github.com/settings/tokens/new?scopes=repo,read%3Aorg&description=Repo2Run"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#a78bfa' }}
              >Personal Access Token</a>
              {' '}(classic) avec les permissions{' '}
              <code style={{ background: '#1e293b', padding: '1px 6px', borderRadius: 4 }}>repo</code>
              {' '}et{' '}
              <code style={{ background: '#1e293b', padding: '1px 6px', borderRadius: 4 }}>read:org</code>.
            </p>

            <label style={{ fontSize: 12, color: '#94a3b8' }}>
              Personal Access Token (PAT)
              <input
                type="password"
                value={patInput}
                onChange={e => setPatInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && patInput.trim() && verifyPat(patInput.trim())}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                style={inputStyle}
                autoFocus
              />
            </label>

            {status === 'error' && (
              <p style={{ color: '#f87171', fontSize: 12, marginTop: 10, marginBottom: 0 }}>❌ {errorMsg}</p>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <button onClick={onClose} style={{ ...btnBase, background: '#1e293b', border: '1px solid #334155' }}>
                Annuler
              </button>
              <button
                onClick={() => verifyPat(patInput.trim())}
                disabled={!patInput.trim() || status === 'loading'}
                style={{
                  ...btnBase, background: '#7c3aed', border: '1px solid #a78bfa',
                  opacity: !patInput.trim() || status === 'loading' ? 0.5 : 1,
                }}
              >
                {status === 'loading' ? '⏳ Vérification…' : 'Connecter'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

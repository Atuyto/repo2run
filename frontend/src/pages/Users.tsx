import React, { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2, RefreshCw, Shield, Eye } from 'lucide-react'
import { User } from '../types'
import { usersApi } from '../api/users'
import { useAuth } from '../store/AuthContext'
import { useToast } from '../store/ToastContext'
import ConfirmModal from '../components/ConfirmModal'

export default function Users() {
  const { user: me } = useAuth()
  const { toast } = useToast()

  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null)

  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<'admin' | 'viewer'>('viewer')
  const [creating, setCreating] = useState(false)

  const fetch = useCallback(async () => {
    setLoading(true)
    try {
      setUsers(await usersApi.list())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newUsername.trim() || !newPassword) return
    setCreating(true)
    try {
      await usersApi.create({ username: newUsername.trim(), password: newPassword, role: newRole })
      toast(`Utilisateur "${newUsername}" créé`, 'success')
      setNewUsername('')
      setNewPassword('')
      setNewRole('viewer')
      await fetch()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setCreating(false)
    }
  }

  const toggleRole = async (user: User) => {
    const newR = user.role === 'admin' ? 'viewer' : 'admin'
    try {
      await usersApi.updateRole(user.id, newR)
      toast(`Rôle de "${user.username}" changé en ${newR}`, 'success')
      await fetch()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    }
  }

  const handleDelete = async (user: User) => {
    try {
      await usersApi.remove(user.id)
      toast(`Utilisateur "${user.username}" supprimé`, 'success')
      await fetch()
    } catch (err: any) {
      toast(err.response?.data?.error ?? err.message, 'error')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Utilisateurs</h1>
          <p className="text-sm text-gray-500 mt-1">{users.length} compte{users.length !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={fetch} className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg">
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Users table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Identifiant</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Rôle</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Créé le</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && users.length === 0
              ? Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i}>
                    {[1, 2, 3, 4].map((j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              : users.map((u) => (
                  <tr key={u.id} className={`hover:bg-gray-50 transition-colors ${u.id === me?.id ? 'bg-blue-50/30' : ''}`}>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {u.username}
                      {u.id === me?.id && (
                        <span className="ml-2 text-xs text-blue-600 font-normal">(vous)</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => u.id !== me?.id && toggleRole(u)}
                        disabled={u.id === me?.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                          u.role === 'admin'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100'
                            : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                        title={u.id === me?.id ? 'Vous ne pouvez pas changer votre propre rôle' : 'Cliquer pour changer le rôle'}
                      >
                        {u.role === 'admin' ? <Shield size={11} /> : <Eye size={11} />}
                        {u.role}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">
                      {new Date(u.created_at).toLocaleDateString('fr-FR', {
                        day: '2-digit', month: '2-digit', year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setDeleteTarget(u)}
                        disabled={u.id === me?.id}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        title={u.id === me?.id ? 'Vous ne pouvez pas supprimer votre compte' : 'Supprimer'}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      {/* Create user form */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <Plus size={16} className="text-blue-600" />
          Ajouter un utilisateur
        </h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="Identifiant"
            className="input"
            required
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Mot de passe"
            className="input"
            required
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as 'admin' | 'viewer')}
            className="input"
          >
            <option value="viewer">viewer</option>
            <option value="admin">admin</option>
          </select>
          <button
            type="submit"
            disabled={creating || !newUsername.trim() || !newPassword}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Plus size={15} />
            {creating ? 'Création…' : 'Créer'}
          </button>
        </form>
      </div>

      {deleteTarget && (
        <ConfirmModal
          title="Supprimer l'utilisateur ?"
          message={`Le compte "${deleteTarget.username}" sera définitivement supprimé.`}
          confirmLabel="Supprimer"
          danger
          onConfirm={() => handleDelete(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  )
}

import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Blocks,
  HardDrive,
  Users,
  LogOut,
  Container,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useAuth } from '../store/AuthContext'
import { useDockerSocket } from '../store/SocketContext'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/containers/new', label: 'Environment Builder', icon: Blocks, adminOnly: true },
  { to: '/images', label: 'Images', icon: HardDrive },
  { to: '/users', label: 'Utilisateurs', icon: Users, adminOnly: true },
]

export default function Sidebar() {
  const { user, isAdmin, logout } = useAuth()
  const { connected } = useDockerSocket()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <aside className="w-60 min-h-screen bg-gray-900 flex flex-col text-white shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-2 px-5 py-5 border-b border-gray-700">
        <Container className="text-blue-400" size={24} />
        <span className="font-bold text-lg tracking-tight">Repo2Run</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems
          .filter((item) => !item.adminOnly || isAdmin)
          .map(({ to, label, icon: Icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
      </nav>

      {/* Footer */}
      <div className="px-4 py-4 border-t border-gray-700 space-y-3">
        {/* Connection status */}
        <div className="flex items-center gap-2 text-xs text-gray-400">
          {connected ? (
            <>
              <Wifi size={13} className="text-emerald-400" />
              <span className="text-emerald-400">Connecté</span>
            </>
          ) : (
            <>
              <WifiOff size={13} className="text-red-400" />
              <span className="text-red-400">Déconnecté</span>
            </>
          )}
        </div>

        {/* User info */}
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{user?.username}</p>
            <p className="text-xs text-gray-400 capitalize">{user?.role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
            title="Déconnexion"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  )
}

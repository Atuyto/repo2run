import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { io, Socket } from 'socket.io-client'
import { useAuth } from './AuthContext'
import { DockerContainer, ContainerStats } from '../types'

interface SocketContextValue {
  containers: DockerContainer[]
  stats: Record<string, ContainerStats>
  connected: boolean
}

const SocketContext = createContext<SocketContextValue>({
  containers: [],
  stats: {},
  connected: false,
})

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth()
  const socketRef = useRef<Socket | null>(null)
  const [containers, setContainers] = useState<DockerContainer[]>([])
  const [stats, setStats] = useState<Record<string, ContainerStats>>({})
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!token) return

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
    })
    socketRef.current = socket

    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))

    socket.on('containers:list', (data: DockerContainer[]) => {
      setContainers(data)
    })

    socket.on('containers:stats', (data: Record<string, ContainerStats>) => {
      setStats((prev) => ({ ...prev, ...data }))
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
      setConnected(false)
    }
  }, [token])

  return (
    <SocketContext.Provider value={{ containers, stats, connected }}>
      {children}
    </SocketContext.Provider>
  )
}

export function useDockerSocket(): SocketContextValue {
  return useContext(SocketContext)
}

import { Server } from 'socket.io'
import docker, { getContainerStats } from './docker'

const BROADCAST_INTERVAL_MS = 3000

export function startSocketServer(io: Server): void {
  let clientCount = 0

  io.on('connection', (socket) => {
    clientCount++
    console.log(`[WS] Client connected: ${socket.id} — total: ${clientCount}`)
    socket.on('disconnect', () => {
      clientCount--
      console.log(`[WS] Client disconnected: ${socket.id} — total: ${clientCount}`)
    })
  })

  setInterval(async () => {
    if (clientCount === 0) return

    try {
      const containers = await docker.listContainers({ all: true })

      // Broadcast current container list
      io.emit('containers:list', containers)

      // Broadcast live stats for running containers
      const running = containers.filter((c) => c.State === 'running')
      if (running.length === 0) return

      const results = await Promise.allSettled(
        running.map(async (c) => ({
          id: c.Id,
          stats: await getContainerStats(c.Id),
        }))
      )

      const statsMap: Record<string, ReturnType<typeof getContainerStats> extends Promise<infer T> ? T : never> = {}
      for (const r of results) {
        if (r.status === 'fulfilled') {
          statsMap[r.value.id] = r.value.stats
        }
      }

      if (Object.keys(statsMap).length > 0) {
        io.emit('containers:stats', statsMap)
      }
    } catch {
      // Docker daemon unreachable — silently skip
    }
  }, BROADCAST_INTERVAL_MS)
}

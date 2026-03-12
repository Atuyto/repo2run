import Dockerode from 'dockerode'
import { ContainerStats } from '../types'

const docker = new Dockerode({ socketPath: '/var/run/docker.sock' })

export default docker

export async function getContainerStats(containerId: string): Promise<ContainerStats> {
  const container = docker.getContainer(containerId)
  const raw = (await container.stats({ stream: false })) as any

  // CPU %
  const cpuDelta =
    raw.cpu_stats.cpu_usage.total_usage - raw.precpu_stats.cpu_usage.total_usage
  const systemDelta =
    (raw.cpu_stats.system_cpu_usage ?? 0) - (raw.precpu_stats.system_cpu_usage ?? 0)
  const numCPUs =
    raw.cpu_stats.online_cpus ?? raw.cpu_stats.cpu_usage.percpu_usage?.length ?? 1
  const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * numCPUs * 100 : 0

  // Memory
  const cache = raw.memory_stats.stats?.cache ?? 0
  const memUsage = Math.max(0, (raw.memory_stats.usage ?? 0) - cache)
  const memLimit = raw.memory_stats.limit ?? 0
  const memPercent = memLimit > 0 ? (memUsage / memLimit) * 100 : 0

  // Network I/O
  let netRx = 0
  let netTx = 0
  if (raw.networks) {
    for (const iface of Object.values(raw.networks) as any[]) {
      netRx += iface.rx_bytes ?? 0
      netTx += iface.tx_bytes ?? 0
    }
  }

  return {
    cpuPercent: Math.min(100, cpuPercent),
    memUsage,
    memLimit,
    memPercent: Math.min(100, memPercent),
    netRx,
    netTx,
  }
}

/**
 * Parse Docker's multiplexed log stream (8-byte frame headers).
 * Falls back to plain text for TTY containers.
 */
export function demuxDockerLogs(buffer: Buffer): string[] {
  const lines: string[] = []

  // Heuristic: if first byte is 0/1/2 it's a multiplexed stream
  if (buffer.length > 8 && buffer[0] <= 2) {
    let offset = 0
    while (offset + 8 <= buffer.length) {
      const frameSize = buffer.readUInt32BE(offset + 4)
      offset += 8
      if (frameSize === 0) continue
      if (offset + frameSize <= buffer.length) {
        lines.push(buffer.slice(offset, offset + frameSize).toString('utf8'))
        offset += frameSize
      } else {
        break
      }
    }
  } else {
    lines.push(buffer.toString('utf8'))
  }

  return lines
    .join('')
    .split('\n')
    .filter((l) => l.trim().length > 0)
}

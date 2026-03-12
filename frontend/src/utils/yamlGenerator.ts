import type { ServiceBlock, NetworkBlock, CloudflareBlock } from '../types'
import type { Edge } from '@xyflow/react'

function indent(n: number) { return '  '.repeat(n) }

function yamlValue(v: string): string {
  // Quote strings that start with special YAML chars or contain colons
  if (/^[:{}&*#[\],|>!%@`]/.test(v) || v.includes(': ') || v === '' || v === 'true' || v === 'false' || /^\d+$/.test(v)) {
    return `"${v.replace(/"/g, '\\"')}"`
  }
  return v
}

export function generateComposeYaml(
  blocks: ServiceBlock[],
  edges: Edge[],
  projectName: string,
  networkBlocks?: NetworkBlock[],
  gitSources?: Array<{ serviceId: string; repoUrl: string; branch: string }>,
  cloudflareBlocks?: CloudflareBlock[],
): string {
  const safeProject = projectName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'project'
  const networkName = `${safeProject}-net`

  // IDs of network nodes and git nodes — edges to/from them are NOT dependencies
  const networkNodeIds = new Set((networkBlocks ?? []).map(n => n.id))
  const gitNodeIds = new Set((gitSources ?? []).map(s => s.serviceId).filter(Boolean))
  // We actually need the git block IDs — we'll collect them from edges source side
  // gitSources maps serviceId (target) → repoUrl, but we need the git block IDs in edges
  // We pass them as gitNodeSourceIds separately from EnvironmentBuilder
  const gitSourceMap = new Map((gitSources ?? []).map(s => [s.serviceId, s]))

  // Build dependsOn map from edges (only service→service edges)
  const dependsMap = new Map<string, Set<string>>()
  for (const edge of edges) {
    if (networkNodeIds.has(edge.target)) continue  // skip network membership edges
    if (gitSourceMap.has(edge.target) && !blocks.find(b => b.id === edge.source)) continue  // skip git source edges
    if (!dependsMap.has(edge.source)) dependsMap.set(edge.source, new Set())
    dependsMap.get(edge.source)!.add(edge.target)
  }

  // Collect named volumes
  const namedVolumes = new Set<string>()
  for (const block of blocks) {
    for (const v of block.volumes) {
      if (v.host && !v.host.startsWith('/') && !v.host.startsWith('.')) {
        namedVolumes.add(v.host)
      }
    }
  }

  const lines: string[] = ['services:']

  for (const block of blocks) {
    const safeName = block.name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || block.id
    lines.push(`${indent(1)}${safeName}:`)

    const gitSrc = gitSourceMap.get(block.id)
    if (gitSrc) {
      lines.push(`${indent(2)}image: ${safeProject}-${safeName}:latest  # source: ${gitSrc.repoUrl}@${gitSrc.branch}`)
    } else if (block.buildContext && block.artifact) {
      lines.push(`${indent(2)}build:`)
      lines.push(`${indent(3)}context: ./${safeName}`)
      lines.push(`${indent(3)}dockerfile: Dockerfile`)
    } else {
      lines.push(`${indent(2)}image: ${yamlValue(block.image)}`)
    }

    lines.push(`${indent(2)}restart: ${block.restartPolicy}`)

    if (block.ports.length > 0) {
      lines.push(`${indent(2)}ports:`)
      for (const p of block.ports) {
        lines.push(`${indent(3)}- "${p.host}:${p.container}${p.protocol === 'udp' ? '/udp' : ''}"`)
      }
    }

    // DNS injection: for each dependency, add {PREFIX}_HOST / {PREFIX}_PORT if not set by user
    const DEP_DEFAULT_PORTS: Record<string, number> = { postgres: 5432, mysql: 3306, mongodb: 27017, redis: 6379 }
    const DB_ENV_OVERRIDES: Record<string, Record<string, { host: string; port?: string }>> = {
      wordpress: { mysql: { host: 'WORDPRESS_DB_HOST' }, postgres: { host: 'WORDPRESS_DB_HOST' } },
    }
    const injectedEnvVars: Array<{ key: string; value: string }> = []
    const depIds = dependsMap.get(block.id)
    if (depIds) {
      const userKeys = new Set(block.envVars.map(e => e.key))
      for (const depId of depIds) {
        const depBlock = blocks.find(b => b.id === depId)
        if (!depBlock) continue
        const depSafeName = depBlock.name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || depBlock.id
        const override = DB_ENV_OVERRIDES[block.catalogId]?.[depBlock.catalogId]
        if (override) {
          if (!userKeys.has(override.host)) injectedEnvVars.push({ key: override.host, value: depSafeName })
          if (override.port) {
            const defaultPort = DEP_DEFAULT_PORTS[depBlock.catalogId]
            if (defaultPort && !userKeys.has(override.port)) injectedEnvVars.push({ key: override.port, value: String(defaultPort) })
          }
        } else {
          const prefix = depBlock.catalogId.toUpperCase().replace(/-/g, '_')
          const hostKey = `${prefix}_HOST`
          const portKey = `${prefix}_PORT`
          if (!userKeys.has(hostKey)) injectedEnvVars.push({ key: hostKey, value: depSafeName })
          const defaultPort = DEP_DEFAULT_PORTS[depBlock.catalogId]
          if (defaultPort && !userKeys.has(portKey)) injectedEnvVars.push({ key: portKey, value: String(defaultPort) })
        }
      }
    }

    const allEnvVars = [...injectedEnvVars, ...block.envVars.filter(e => e.key)]
    if (allEnvVars.length > 0) {
      lines.push(`${indent(2)}environment:`)
      for (const e of allEnvVars) {
        lines.push(`${indent(3)}${e.key}: ${yamlValue(e.value ?? '')}`)
      }
    }

    if (block.volumes.length > 0) {
      lines.push(`${indent(2)}volumes:`)
      for (const v of block.volumes) {
        if (v.host && v.container) lines.push(`${indent(3)}- ${v.host}:${v.container}`)
      }
    }

    // healthcheck for well-known services (required for condition: service_healthy)
    // CMD-SHELL takes a single shell string; CMD takes individual args — handled separately
    const HEALTHCHECKS: Record<string, { test: string[]; interval?: string; timeout?: string; retries?: number }> = {
      postgres: { test: ['CMD-SHELL', 'pg_isready -U ${POSTGRES_USER:-postgres}'], interval: '10s', timeout: '5s', retries: 5 },
      mysql:    { test: ['CMD', 'mysqladmin', 'ping', '-h', '127.0.0.1', '--silent'],          interval: '10s', timeout: '5s', retries: 5 },
      mongodb:  { test: ['CMD-SHELL', "mongosh --quiet --eval \"db.adminCommand('ping')\""],   interval: '10s', timeout: '5s', retries: 5 },
      redis:    { test: ['CMD', 'redis-cli', 'ping'],                                          interval: '10s', timeout: '3s', retries: 5 },
    }
    const hc = HEALTHCHECKS[block.catalogId]
    if (hc) {
      lines.push(`${indent(2)}healthcheck:`)
      lines.push(`${indent(3)}test: [${hc.test.map(t => `"${t}"`).join(', ')}]`)
      lines.push(`${indent(3)}interval: ${hc.interval ?? '10s'}`)
      lines.push(`${indent(3)}timeout: ${hc.timeout ?? '5s'}`)
      lines.push(`${indent(3)}retries: ${hc.retries ?? 5}`)
    }

    // depends_on from edges
    const deps = dependsMap.get(block.id)
    if (deps && deps.size > 0) {
      lines.push(`${indent(2)}depends_on:`)
      for (const depId of deps) {
        const depBlock = blocks.find(b => b.id === depId)
        if (depBlock) {
          const depName = depBlock.name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || depBlock.id
          lines.push(`${indent(3)}${depName}:`)
          lines.push(`${indent(4)}condition: service_healthy`)
        }
      }
    }

    lines.push(`${indent(2)}networks:`)
    lines.push(`${indent(3)}- ${networkName}`)
    // Resolve network IDs to names for custom networks
    if (block.networks && block.networks.length > 0 && networkBlocks) {
      for (const netId of block.networks) {
        const net = networkBlocks.find(n => n.id === netId)
        if (net) lines.push(`${indent(3)}- ${net.name}`)
      }
    }
    lines.push('')
  }

  // ── Cloudflare Tunnel services ──────────────────────────────────────────────
  for (let i = 0; i < (cloudflareBlocks ?? []).length; i++) {
    const cf = cloudflareBlocks![i]
    const cfName = i === 0 ? 'cloudflare-tunnel' : `cloudflare-tunnel-${i + 1}`
    lines.push(`${indent(1)}${cfName}:`)
    lines.push(`${indent(2)}image: cloudflare/cloudflared:latest`)
    lines.push(`${indent(2)}container_name: ${cfName}`)
    lines.push(`${indent(2)}command: tunnel run`)
    lines.push(`${indent(2)}restart: always`)
    if (cf.tunnelToken) {
      lines.push(`${indent(2)}environment:`)
      lines.push(`${indent(3)}TUNNEL_TOKEN: ${yamlValue(cf.tunnelToken)}`)
    } else {
      lines.push(`${indent(2)}environment:`)
      lines.push(`${indent(3)}TUNNEL_TOKEN: "" # À renseigner`)
    }
    if (cf.domain) {
      lines.push(`${indent(2)}# Expose: ${cf.domain}`)
    }
    lines.push(`${indent(2)}networks:`)
    lines.push(`${indent(3)}- ${networkName}`)
    lines.push('')
  }

  lines.push('networks:')
  lines.push(`${indent(1)}${networkName}:`)
  lines.push(`${indent(2)}driver: bridge`)
  // Custom network definitions
  for (const net of (networkBlocks ?? [])) {
    lines.push(`${indent(1)}${net.name}:`)
    if (net.external) {
      lines.push(`${indent(2)}external: true`)
    } else {
      lines.push(`${indent(2)}driver: ${net.driver}`)
    }
  }

  if (namedVolumes.size > 0) {
    lines.push('')
    lines.push('volumes:')
    for (const vol of namedVolumes) {
      lines.push(`${indent(1)}${vol}:`)
    }
  }

  return lines.join('\n')
}

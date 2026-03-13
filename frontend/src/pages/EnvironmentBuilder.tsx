import { useState, useCallback, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
  MarkerType,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import type { ServiceBlock, ServiceCatalogEntry, NetworkBlock, GitBlock, CloudflareBlock, DockerContainer } from '../types'
import { ServiceCatalogPanel, SERVICE_CATALOG, PRESETS, type Preset } from '../components/builder/ServiceCatalogPanel'
import { ServiceNode } from '../components/builder/ServiceNode'
import { NetworkNode } from '../components/builder/NetworkNode'
import { GitNode } from '../components/builder/GitNode'
import { CloudflareNode } from '../components/builder/CloudflareNode'
import { ServiceConfigDrawer } from '../components/builder/ServiceConfigDrawer'
import { YamlPreviewModal } from '../components/builder/YamlPreviewModal'
import { GitHubConnectModal, GITHUB_PAT_KEY } from '../components/builder/GitHubConnectModal'
import { GitRepoPickerModal } from '../components/builder/GitRepoPickerModal'
import type { DetectedRepoInfo } from '../utils/detectGitRepo'
import { generateComposeYaml } from '../utils/yamlGenerator'
import { deployCompose, getCanvasState, getProjectSource } from '../api/compose'
import { containersApi } from '../api/containers'

const nodeTypes = { serviceNode: ServiceNode, networkNode: NetworkNode, gitNode: GitNode, cloudflareNode: CloudflareNode }

let idCounter = 0
function newId() { return `s-${++idCounter}` }
let netCounter = 0
function newNetId() { return `net-${++netCounter}` }
let ghCounter = 0
function newGhId() { return `gh-${++ghCounter}` }
let cfCounter = 0
function newCfId() { return `cf-${++cfCounter}` }

function catalogEntryFor(id: string): ServiceCatalogEntry {
  return SERVICE_CATALOG.find(e => e.id === id) ?? SERVICE_CATALOG[SERVICE_CATALOG.length - 1]
}

// Guess catalog entry from a Docker image name (e.g. "postgres:16" → id "postgres")
function catalogIdFromImage(image: string): string {
  const baseName = image.split(':')[0].split('/').pop() ?? ''
  const byId = SERVICE_CATALOG.find(e => e.id === baseName)
  if (byId) return byId.id
  const byImage = SERVICE_CATALOG.find(e => e.defaultImage.split(':')[0] === image.split(':')[0])
  if (byImage) return byImage.id
  return SERVICE_CATALOG[SERVICE_CATALOG.length - 1].id
}

function catalogIdFromComposeService(service: { name: string; image?: string; buildContext?: string }): string {
  if (service.image?.trim()) return catalogIdFromImage(service.image)
  const hint = `${service.name} ${service.buildContext ?? ''}`.toLowerCase()
  if (hint.includes('front') || hint.includes('web') || hint.includes('vite') || hint.includes('nginx')) return 'nginx'
  if (hint.includes('back') || hint.includes('api') || hint.includes('node')) return 'node'
  return 'custom'
}

function blockToNode(block: ServiceBlock, entry: ServiceCatalogEntry, position?: { x: number; y: number }): Node {
  return {
    id: block.id,
    type: 'serviceNode',
    position: position ?? { x: Math.random() * 500 + 100, y: Math.random() * 300 + 80 },
    data: {
      block,
      color: entry.color,
      icon: entry.icon,
      onSelect: () => {},   // filled dynamically in EnvironmentBuilder
    },
  }
}

function EnvironmentBuilderInner() {
  const { screenToFlowPosition, getNode } = useReactFlow()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [blocks, setBlocks] = useState<ServiceBlock[]>([])
  const [networkBlocks, setNetworkBlocks] = useState<NetworkBlock[]>([])
  const [gitBlocks, setGitBlocks] = useState<GitBlock[]>([])
  const [cfBlocks, setCfBlocks] = useState<CloudflareBlock[]>([])
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [projectName, setProjectName] = useState('mon-projet')
  const [showYaml, setShowYaml] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [deployResult, setDeployResult] = useState<{ created: string[]; errors: string[] } | null>(null)
  const [gitPickerId, setGitPickerId] = useState<string | null>(null)
  const [showGitHubConnect, setShowGitHubConnect] = useState(false)
  const [githubPat, setGithubPat] = useState(() => localStorage.getItem(GITHUB_PAT_KEY) ?? '')

  // ── Persist GitHub PAT and update all gitNode data ─────────────────────────
  function saveGithubPat(pat: string) {
    setGithubPat(pat)
    setNodes(nds => nds.map(n =>
      n.type === 'gitNode' ? { ...n, data: { ...n.data, githubConnected: !!pat } } : n
    ))
  }

  // ── Update a node's data when block changes ────────────────────────────────
  function syncNode(updatedBlock: ServiceBlock) {
    const entry = catalogEntryFor(updatedBlock.catalogId)
    setNodes(nds => nds.map(n =>
      n.id === updatedBlock.id
        ? { ...n, data: { ...n.data, block: updatedBlock, color: entry.color, icon: entry.icon, onSelect: handleSelect } }
        : n
    ))
  }

  // ── Select handler (wired into node data) ─────────────────────────────────
  const handleSelect = useCallback((id: string) => {
    setSelectedId(prev => prev === id ? null : id)
  }, [])

  // ── Add network node ──────────────────────────────────────────────────────
  function handleAddNetwork(position?: { x: number; y: number }) {
    const id = newNetId()
    const block: NetworkBlock = {
      id,
      name: `network-${netCounter}`,
      driver: 'bridge',
    }
    const node: Node = {
      id: block.id,
      type: 'networkNode',
      position: position ?? { x: Math.random() * 400 + 200, y: Math.random() * 200 + 150 },
      data: {
        block,
        onUpdate: handleUpdateNetwork,
        onSelect: handleSelect,
      },
    }
    setNetworkBlocks(prev => [...prev, block])
    setNodes(prev => [...prev, node])
  }

  // ── Update network block ──────────────────────────────────────────────────
  function handleUpdateNetwork(updated: NetworkBlock) {
    setNetworkBlocks(prev => prev.map(n => n.id === updated.id ? updated : n))
    setNodes(nds => nds.map(n =>
      n.id === updated.id
        ? { ...n, data: { ...n.data, block: updated } }
        : n
    ))
  }

  // ── Add git source node ───────────────────────────────────────────────────
  function handleAddGit(position?: { x: number; y: number }) {
    const id = newGhId()
    const block: GitBlock = { id, name: `git-${ghCounter}`, repoUrl: '', branch: 'main' }
    const node: Node = {
      id: block.id,
      type: 'gitNode',
      position: position ?? { x: Math.random() * 400 + 200, y: Math.random() * 200 + 150 },
      data: { block, onUpdate: handleUpdateGit, onSelect: handleSelect, onBrowse: (id: string) => setGitPickerId(id), onAutoConfig: handleAutoConfigFromGit, githubConnected: !!localStorage.getItem(GITHUB_PAT_KEY) },
    }
    setGitBlocks(prev => [...prev, block])
    setNodes(prev => [...prev, node])
  }

  function handleUpdateGit(updated: GitBlock) {
    setGitBlocks(prev => prev.map(g => g.id === updated.id ? updated : g))
    setNodes(nds => nds.map(n =>
      n.id === updated.id ? { ...n, data: { ...n.data, block: updated } } : n
    ))
  }

  // ── Add cloudflare tunnel node ────────────────────────────────────────────
  function handleAddCloudflare(position?: { x: number; y: number }) {
    const id = newCfId()
    const block: CloudflareBlock = { id, domain: '', tunnelToken: '' }
    const node: Node = {
      id: block.id,
      type: 'cloudflareNode',
      position: position ?? { x: Math.random() * 400 + 200, y: Math.random() * 200 + 150 },
      data: { block, onUpdate: handleUpdateCloudflare, onSelect: handleSelect },
    }
    setCfBlocks(prev => [...prev, block])
    setNodes(prev => [...prev, node])
  }

  function handleUpdateCloudflare(updated: CloudflareBlock) {
    setCfBlocks(prev => prev.map(c => c.id === updated.id ? updated : c))
    setNodes(nds => nds.map(n =>
      n.id === updated.id ? { ...n, data: { ...n.data, block: updated } } : n
    ))
  }

  // ── Auto-configure or create service node from Git detection ───────────────
  function handleAutoConfigFromGit(gitId: string, info: DetectedRepoInfo) {
    if (info.type === 'unknown') return
    setEdges(currentEdges => {
      const buildEdges = currentEdges.filter(e => e.source === gitId)

      if (info.type === 'compose' && info.composeServices && info.composeServices.length > 0) {
        const gitNode = nodes.find(n => n.id === gitId)
        const baseX = (gitNode?.position.x ?? 300) + 340
        const baseY = gitNode?.position.y ?? 200

        const connectedIds = buildEdges.map(e => e.target)
        const connectedBlocks = blocks.filter(b => connectedIds.includes(b.id))

        // Update already connected services in order.
        const toUpdate = connectedBlocks.slice(0, info.composeServices.length)
        if (toUpdate.length > 0) {
          const updateMap = new Map<string, ServiceBlock>()
          toUpdate.forEach((block, index) => {
            const svc = info.composeServices![index]
            const catalogId = catalogIdFromComposeService(svc)
            const entry = catalogEntryFor(catalogId)
            const serviceName = svc.name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || block.name
            updateMap.set(block.id, {
              ...block,
              catalogId,
              name: serviceName,
              image: svc.image?.trim() || entry.defaultImage,
              ports: (svc.port && svc.containerPort)
                ? [{ host: svc.port, container: svc.containerPort, protocol: 'tcp' }]
                : entry.defaultPorts.map(p => ({ ...p })),
            })
          })
          setBlocks(prev => prev.map(b => updateMap.get(b.id) ?? b))
          setNodes(prev => prev.map(n => {
            const updated = updateMap.get(n.id)
            if (!updated) return n
            const entry = catalogEntryFor(updated.catalogId)
            return { ...n, data: { ...n.data, block: updated, color: entry.color, icon: entry.icon, onSelect: handleSelect } }
          }))
        }

        // Create missing services not already connected.
        const missing = info.composeServices.slice(connectedBlocks.length)
        if (missing.length === 0) return currentEdges

        const newBlocks: ServiceBlock[] = []
        const newNodes: Node[] = []
        const newEdges: Edge[] = []

        for (let i = 0; i < missing.length; i++) {
          const svc = missing[i]
          const catalogId = catalogIdFromComposeService(svc)
          const entry = catalogEntryFor(catalogId)
          const svcId = newId()
          const serviceName = svc.name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || `${catalogId}-${idCounter}`

          const block: ServiceBlock = {
            id: svcId,
            catalogId,
            name: serviceName,
            image: svc.image?.trim() || entry.defaultImage,
            ports: (svc.port && svc.containerPort)
              ? [{ host: svc.port, container: svc.containerPort, protocol: 'tcp' }]
              : entry.defaultPorts.map(p => ({ ...p })),
            envVars: [],
            volumes: [],
            dependsOn: [],
            networks: [],
            restartPolicy: 'unless-stopped',
          }

          const svcNode = blockToNode(block, entry, {
            x: baseX,
            y: baseY + (connectedBlocks.length + i) * 170,
          })
          svcNode.data = { ...svcNode.data, onSelect: handleSelect }

          newBlocks.push(block)
          newNodes.push(svcNode)
          newEdges.push({
            id: `e-${gitId}-${svcId}`,
            source: gitId,
            target: svcId,
            type: 'default',
            animated: true,
            style: { strokeDasharray: '6 3', stroke: '#7c3aed', strokeWidth: 2 },
            label: 'build',
            labelStyle: { fill: '#a78bfa', fontSize: 11 },
            labelBgStyle: { fill: '#1e1b4b' },
            markerEnd: { type: MarkerType.ArrowClosed, color: '#7c3aed' },
          })
        }

        setBlocks(prev => [...prev, ...newBlocks])
        setNodes(prev => [...prev, ...newNodes])
        return [...currentEdges, ...newEdges]
      }

      if (buildEdges.length > 0) {
        // Update existing connected services
        setBlocks(prev => prev.map(b => {
          if (buildEdges.some(e => e.target === b.id)) {
            const updated = { ...b, ports: [{ host: info.port, container: info.containerPort, protocol: 'tcp' as const }] }
            syncNode(updated)
            return updated
          }
          return b
        }))
        return currentEdges
      }

      // No edge yet — auto-create service node + build edge
      const gitNode = nodes.find(n => n.id === gitId)
      const pos = {
        x: (gitNode?.position.x ?? 300) + 340,
        y: gitNode?.position.y ?? 200,
      }
      const entry = catalogEntryFor(info.catalogId)
      const svcId = newId()
      const block: ServiceBlock = {
        id: svcId,
        catalogId: info.catalogId,
        name: `${info.label.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${idCounter}`,
        image: entry.defaultImage,
        ports: [{ host: info.port, container: info.containerPort, protocol: 'tcp' }],
        envVars: [],
        volumes: [],
        dependsOn: [],
        networks: [],
        restartPolicy: 'unless-stopped',
      }
      const svcNode = blockToNode(block, entry, pos)
      svcNode.data = { ...svcNode.data, onSelect: handleSelect }
      setBlocks(prev => [...prev, block])
      setNodes(prev => [...prev, svcNode])

      const buildEdge: Edge = {
        id: `e-${gitId}-${svcId}`,
        source: gitId,
        target: svcId,
        type: 'default',
        animated: true,
        style: { strokeDasharray: '6 3', stroke: '#7c3aed', strokeWidth: 2 },
        label: 'build',
        labelStyle: { fill: '#a78bfa', fontSize: 11 },
        labelBgStyle: { fill: '#1e1b4b' },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#7c3aed' },
      }
      return [...currentEdges, buildEdge]
    })
  }

  // ── Add service from catalog ───────────────────────────────────────────────
  function handleAddService(entry: ServiceCatalogEntry, position?: { x: number; y: number }) {
    const id = newId()
    const block: ServiceBlock = {
      id,
      catalogId: entry.id,
      name: `${entry.label.toLowerCase().replace(/\s+/g, '-')}-${idCounter}`,
      image: entry.defaultImage,
      ports: entry.defaultPorts.map(p => ({ ...p })),
      envVars: (entry.defaultEnvVars ?? []).map(e => ({ ...e })),
      volumes: [],
      dependsOn: [],
      networks: [],
      restartPolicy: 'unless-stopped',
    }
    const node = blockToNode(block, entry, position)
    node.data = { ...node.data, onSelect: handleSelect }
    setBlocks(prev => [...prev, block])
    setNodes(prev => [...prev, node])
  }

  // ── Update block via drawer ────────────────────────────────────────────────
  function handleUpdateBlock(updated: ServiceBlock) {
    setBlocks(prev => prev.map(b => b.id === updated.id ? updated : b))
    syncNode(updated)
  }

  // ── Delete selected node (service or network) ─────────────────────────────
  function handleDeleteSelected() {
    if (!selectedId) return
    const isNetwork = networkBlocks.some(n => n.id === selectedId)
    const isGit = gitBlocks.some(g => g.id === selectedId)
    const isCf = cfBlocks.some(c => c.id === selectedId)
    if (isNetwork) {
      setNetworkBlocks(prev => prev.filter(n => n.id !== selectedId))
      // Remove this network from all services
      setBlocks(prev => prev.map(b => ({ ...b, networks: b.networks.filter(nid => nid !== selectedId) })))
    } else if (isGit) {
      setGitBlocks(prev => prev.filter(g => g.id !== selectedId))
    } else if (isCf) {
      setCfBlocks(prev => prev.filter(c => c.id !== selectedId))
    } else {
      setBlocks(prev => prev
        .filter(b => b.id !== selectedId)
        .map(b => ({ ...b, dependsOn: b.dependsOn.filter(d => d !== selectedId) }))
      )
    }
    setNodes(prev => prev.filter(n => n.id !== selectedId))
    setEdges(prev => prev.filter(e => e.source !== selectedId && e.target !== selectedId))
    setSelectedId(null)
  }

  // ── Keyboard Delete/Backspace shortcut ────────────────────────────────────
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return
      handleDeleteSelected()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedId, networkBlocks, gitBlocks, cfBlocks])

  // ── Add preset (multiple services + edges at once) ────────────────────────
  function handleAddPreset(preset: Preset) {
    const baseX = 120 + Math.random() * 100
    const baseY = 120 + Math.random() * 80
    const newBlocks: ServiceBlock[] = []
    const newNodes: Node[] = []
    const idMap: string[] = []

    for (const svc of preset.services) {
      const id = newId()
      idMap.push(id)
      const entry = catalogEntryFor(svc.catalogId)
      const block: ServiceBlock = {
        id,
        catalogId: svc.catalogId,
        name: `${svc.name}-${idCounter}`,
        image: svc.image,
        ports: svc.ports.map(p => ({ ...p })),
        envVars: svc.envVars.map(e => ({ ...e })),
        volumes: [],
        dependsOn: [],
        networks: [],
        restartPolicy: svc.restartPolicy,
      }
      const node = blockToNode(block, entry, { x: baseX + svc.offsetX, y: baseY + svc.offsetY })
      node.data = { ...node.data, onSelect: handleSelect }
      newBlocks.push(block)
      newNodes.push(node)
    }

    const newEdges: Edge[] = preset.edges.map(e => {
      const sourceId = idMap[e.sourceIndex]  // dependency (left node)
      const targetId = idMap[e.targetIndex]  // dependent  (right node)
      // target depends on source (arrow: dependency → dependent)
      newBlocks[e.targetIndex].dependsOn.push(sourceId)
      return {
        id: `e-${sourceId}-${targetId}`,
        source: sourceId,
        target: targetId,
        markerEnd: { type: MarkerType.ArrowClosed, color: '#60a5fa' },
        style: { stroke: '#60a5fa', strokeWidth: 2 },
        animated: true,
      }
    })

    setBlocks(prev => [...prev, ...newBlocks])
    setNodes(prev => [...prev, ...newNodes])
    setEdges(prev => [...prev, ...newEdges])
  }

  // ── Connect (arrow drawn between nodes) ───────────────────────────────────
  const onConnect = useCallback((params: Connection) => {
    const sourceNode = getNode(params.source!)
    const targetNode = getNode(params.target!)
    const isNetworkEdge = targetNode?.type === 'networkNode'
    const isGitEdge = sourceNode?.type === 'gitNode'
    const isCfEdge = sourceNode?.type === 'cloudflareNode'

    if (isCfEdge) {
      // Orange animated edge: cloudflare tunnel exposes a service
      setEdges(eds => addEdge({
        ...params,
        markerEnd: { type: MarkerType.ArrowClosed, color: '#F6821F' },
        style: { stroke: '#F6821F', strokeWidth: 2 },
        animated: true,
        label: 'expose',
        labelStyle: { fill: '#fed7aa', fontSize: 10 },
        labelBgStyle: { fill: '#1c0a00', fillOpacity: 0.85 },
      }, eds))
      // No dependsOn modification — CF tunnel is independent
    } else if (isNetworkEdge) {
      // Green dashed edge: service joins a network
      setEdges(eds => addEdge({
        ...params,
        style: { stroke: '#10b981', strokeWidth: 2, strokeDasharray: '6 3' },
        animated: false,
      }, eds))
      if (params.source && params.target) {
        setBlocks(prev => prev.map(b =>
          b.id === params.source
            ? { ...b, networks: [...new Set([...b.networks, params.target!])] }
            : b
        ))
      }
    } else if (isGitEdge) {
      // Violet animated edge: git source feeds a service
      setEdges(eds => addEdge({
        ...params,
        markerEnd: { type: MarkerType.ArrowClosed, color: '#7c3aed' },
        style: { stroke: '#7c3aed', strokeWidth: 2 },
        animated: true,
        label: 'build',
        labelStyle: { fill: '#a78bfa', fontSize: 10 },
        labelBgStyle: { fill: '#1e1b4b', fillOpacity: 0.8 },
      }, eds))
    } else {
      // Blue animated edge: service dependency
      setEdges(eds => addEdge({
        ...params,
        markerEnd: { type: MarkerType.ArrowClosed, color: '#60a5fa' },
        style: { stroke: '#60a5fa', strokeWidth: 2 },
        animated: true,
      }, eds))
      // Update dependsOn: draw FROM dependency (source) TO dependent (target)
      if (params.source && params.target) {
        setBlocks(prev => prev.map(b =>
          b.id === params.target
            ? { ...b, dependsOn: [...new Set([...b.dependsOn, params.source!])] }
            : b
        ))
      }
    }
  }, [setEdges, getNode])

  // ── Edges deleted → remove from dependsOn or networks ───────────────────
  function onEdgesDelete(deleted: Edge[]) {
    for (const edge of deleted) {
      const sourceNode = getNode(edge.source)
      if (sourceNode?.type === 'gitNode' || sourceNode?.type === 'cloudflareNode') {
        // Nothing to clean up in blocks (tracked from edges only)
        continue
      }
      const targetNode = getNode(edge.target)
      if (targetNode?.type === 'networkNode') {
        // Remove this network from the source service
        setBlocks(prev => prev.map(b =>
          b.id === edge.source
            ? { ...b, networks: b.networks.filter(nid => nid !== edge.target) }
            : b
        ))
      } else {
        setBlocks(prev => prev.map(b =>
          b.id === edge.target
            ? { ...b, dependsOn: b.dependsOn.filter(d => d !== edge.source) }
            : b
        ))
      }
    }
  }

  // ── Load canvas state from URL (?project=xxx) ──────────────────────────────
  useEffect(() => {
    const project = searchParams.get('project')
    if (!project) return
    setProjectName(project)
    getCanvasState(project).then(async state => {
      if (!state) {
        // No saved canvas — reconstruct from running containers via inspect
        let all: DockerContainer[] = []
        try { all = await containersApi.list() } catch { return }
        const projectContainers = all.filter(
          c => c.Labels?.['com.docker.compose.project'] === project
        )
        if (projectContainers.length === 0) return

        // Inspect all containers in parallel for full config (env vars, restart policy, etc.)
        const inspected = await Promise.all(
          projectContainers.map(c => containersApi.inspect(c.Id).catch(() => null))
        )

        // Also try to read the original docker-compose.yml from the host
        const projectSource = await getProjectSource(project).catch(() => null)

        // Known system env vars injected by Docker/Compose — hide from the user
        const SYSTEM_ENV_PREFIXES = ['PATH=', 'HOSTNAME=', 'HOME=', 'TERM=', 'container=']

        const svcNameToId = new Map<string, string>()
        const newBlocks: ServiceBlock[] = []
        const allNodes: Node[] = []
        projectContainers.forEach((c, i) => {
          const info = inspected[i]
          const svcName = c.Labels?.['com.docker.compose.service']
            ?? c.Names[0]?.replace(/^\/?/, '') ?? `service-${i}`
          const srcDef = projectSource?.[svcName]
          const catalogId = catalogIdFromImage(c.Image)
          const entry = catalogEntryFor(catalogId)
          const id = newId()
          svcNameToId.set(svcName, id)

          // Prefer env from compose source (includes variable names before interpolation)
          // Fall back to inspect (has resolved values)
          let envVars: { key: string; value: string }[] = []
          if (srcDef?.env) {
            envVars = Object.entries(srcDef.env).map(([k, v]) => ({ key: k, value: v }))
          } else {
            const rawEnv: string[] = info?.Config?.Env ?? []
            envVars = rawEnv
              .filter(e => !SYSTEM_ENV_PREFIXES.some(p => e.startsWith(p)))
              .map(e => {
                const idx = e.indexOf('=')
                return idx === -1 ? { key: e, value: '' } : { key: e.slice(0, idx), value: e.slice(idx + 1) }
              })
          }

          // Restart policy: prefer source compose, then inspect
          const restartName = srcDef?.restartPolicy ?? info?.HostConfig?.RestartPolicy?.Name ?? 'unless-stopped'
          const restartPolicy = (['no', 'always', 'unless-stopped', 'on-failure'].includes(restartName)
            ? restartName : 'unless-stopped') as ServiceBlock['restartPolicy']

          // Volumes: prefer compose source (host-relative paths), fall back to inspect Binds
          let volumes: { host: string; container: string }[] = []
          if (srcDef?.volumes && srcDef.volumes.length > 0) {
            volumes = srcDef.volumes.map((v: string) => {
              const parts = v.split(':')
              return { host: parts[0], container: parts[1] ?? '' }
            }).filter((v: { host: string; container: string }) => v.host && v.container)
          } else {
            const binds: string[] = info?.HostConfig?.Binds ?? []
            volumes = binds.map((b: string) => {
              const parts = b.split(':')
              return { host: parts[0], container: parts[1] ?? '' }
            }).filter((v: { host: string; container: string }) => v.host && v.container)
          }

          // Image: if compose has a build context use the service name as image display,
          // but mark as buildContext so the YAML generator uses build: instead of image:
          const hasBuild = !!srcDef?.build
          const imageRef = srcDef?.image ?? c.Image

          const block: ServiceBlock = {
            id,
            catalogId,
            name: svcName,
            image: imageRef,
            ports: [...new Map(
              (c.Ports ?? [])
                .filter(p => p.PublicPort)
                .map(p => ({ host: p.PublicPort!, container: p.PrivatePort, protocol: p.Type as 'tcp' | 'udp' }))
                .map(p => [`${p.host}:${p.container}:${p.protocol}`, p] as const)
            ).values()],
            envVars,
            volumes,
            dependsOn: [],
            networks: [],
            restartPolicy,
            ...(hasBuild ? { buildContext: true, artifactFileName: srcDef!.build } : {}),
            _rawDependsOn: c.Labels?.['com.docker.compose.depends_on'],
          } as any
          const pos = { x: 150 + (i % 3) * 340, y: 100 + Math.floor(i / 3) * 230 }
          const node = blockToNode(block, entry, pos)
          node.data = { ...node.data, onSelect: handleSelect }
          newBlocks.push(block)
          allNodes.push(node)
        })
        // Wire up dependsOn edges now that all IDs are known
        const discoveredEdges: Edge[] = []
        for (const block of newBlocks) {
          const raw = (block as any)._rawDependsOn
          delete (block as any)._rawDependsOn
          if (!raw) continue
          let depNames: string[] = []
          try {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) {
              // Our custom format: ["backend", ...]
              depNames = parsed
            } else if (parsed && typeof parsed === 'object') {
              // Docker Compose v2 JSON object format
              depNames = Object.keys(parsed)
            }
          } catch {
            // Docker Compose v2 string format: "backend:service_started:false,other:service_started:true"
            depNames = raw.split(',').map((s: string) => s.split(':')[0].trim()).filter(Boolean)
          }
          for (const depName of depNames) {
            const depId = svcNameToId.get(depName)
            if (!depId) continue
            block.dependsOn.push(depId)
            discoveredEdges.push({
              id: `e-${depId}-${block.id}`,
              source: depId,
              target: block.id,
              markerEnd: { type: MarkerType.ArrowClosed, color: '#60a5fa' },
              style: { stroke: '#60a5fa', strokeWidth: 2 },
              animated: true,
            })
          }
        }
        setBlocks(newBlocks)
        setNodes(allNodes)
        if (discoveredEdges.length > 0) setEdges(discoveredEdges)
        return
      }
      const s = state as any
      if (s.blocks) setBlocks(s.blocks)
      if (s.networkBlocks) setNetworkBlocks(s.networkBlocks)
      if (s.gitBlocks) setGitBlocks(s.gitBlocks)
      if (s.cfBlocks) setCfBlocks(s.cfBlocks)
      if (s.edges) setEdges(s.edges)
      const positions: Record<string, { x: number; y: number }> = s.nodePositions ?? {}
      const allNodes: Node[] = []
      if (s.blocks) {
        for (const block of s.blocks as ServiceBlock[]) {
          const entry = catalogEntryFor(block.catalogId)
          const pos = positions[block.id] ?? { x: Math.random() * 500, y: Math.random() * 300 }
          const node = blockToNode(block, entry, pos)
          node.data = { ...node.data, onSelect: handleSelect }
          allNodes.push(node)
        }
      }
      if (s.networkBlocks) {
        for (const nb of s.networkBlocks as NetworkBlock[]) {
          const pos = positions[nb.id] ?? { x: Math.random() * 400, y: 350 }
          allNodes.push({
            id: nb.id, type: 'networkNode', position: pos,
            data: { block: nb, onUpdate: handleUpdateNetwork, onSelect: handleSelect },
          })
        }
      }
      if (s.gitBlocks) {
        for (const gb of s.gitBlocks as GitBlock[]) {
          const pos = positions[gb.id] ?? { x: Math.random() * 400, y: 100 }
          allNodes.push({
            id: gb.id, type: 'gitNode', position: pos,
            data: {
              block: gb, onUpdate: handleUpdateGit, onSelect: handleSelect,
              onBrowse: (id: string) => setGitPickerId(id),
              onAutoConfig: handleAutoConfigFromGit,
              githubConnected: !!localStorage.getItem(GITHUB_PAT_KEY),
            },
          })
        }
      }
      if (s.cfBlocks) {
        for (const cf of s.cfBlocks as CloudflareBlock[]) {
          const pos = positions[cf.id] ?? { x: Math.random() * 400, y: 200 }
          allNodes.push({
            id: cf.id, type: 'cloudflareNode', position: pos,
            data: { block: cf, onUpdate: handleUpdateCloudflare, onSelect: handleSelect },
          })
        }
      }
      setNodes(allNodes)
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Deploy ─────────────────────────────────────────────────────────────────
  async function handleDeploy() {
    if (blocks.length === 0) return
    setDeploying(true)
    setDeployResult(null)
    try {
      const artifactFiles = new Map<string, File>()
      // Inject cloudflare blocks as synthetic services
      const syntheticCfServices: ServiceBlock[] = cfBlocks.map((cf, i): ServiceBlock => ({
        id: cf.id,
        catalogId: 'cloudflared',
        name: i === 0 ? 'cloudflare-tunnel' : `cloudflare-tunnel-${i + 1}`,
        image: 'cloudflare/cloudflared:latest',
        ports: [],
        envVars: cf.tunnelToken ? [{ key: 'TUNNEL_TOKEN', value: cf.tunnelToken }] : [],
        volumes: [],
        dependsOn: [],
        networks: [],
        restartPolicy: 'always',
        command: ['tunnel', 'run'],
      }))

      const services = [...syntheticCfServices, ...blocks].map(b => {
        const { artifact, ...rest } = b
        if (artifact?.fileObject) {
          artifactFiles.set(b.id, artifact.fileObject)
          return {
            ...rest,
            buildContext: true,
            artifactFileName: artifact.fileName,
            javaVersion: artifact.javaVersion ?? '21',
          }
        }
        return rest
      })
      const networkDefs = networkBlocks.map(n => ({ name: n.name, driver: n.driver, external: n.external }))
      // Resolve network IDs to names for each service
      const servicesWithNetworkNames = services.map(s => ({
        ...s,
        networks: (s.networks ?? []).map(netId => {
          const net = networkBlocks.find(n => n.id === netId)
          return net ? net.name : netId
        }),
      }))
      // Extract git sources from edges
      const githubSources = edges
        .filter(e => gitBlocks.some(g => g.id === e.source))
        .map(e => {
          const git = gitBlocks.find(g => g.id === e.source)!
          return { serviceId: e.target, repoUrl: git.repoUrl, branch: git.branch, pat: git.pat }
        })
      const nodePositions: Record<string, { x: number; y: number }> = {}
      for (const n of nodes) nodePositions[n.id] = n.position
      const canvasState = { blocks, networkBlocks, gitBlocks, cfBlocks, edges, nodePositions }
      const result = await deployCompose(projectName, servicesWithNetworkNames, artifactFiles, networkDefs, githubSources, canvasState)
      if (result.errors.length === 0) {
        navigate('/')
        return
      }
      setDeployResult(result)
    } catch (err: unknown) {
      setDeployResult({ created: [], errors: [String(err)] })
    } finally {
      setDeploying(false)
    }
  }

  // ── Drag & drop from catalog ──────────────────────────────────────────────
  function onDragOver(e: React.DragEvent) {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    const catalogId = e.dataTransfer.getData('application/repo2run-catalogid')
    if (!catalogId) return
    const entry = SERVICE_CATALOG.find(c => c.id === catalogId)
    if (!entry) return
    const position = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    handleAddService(entry, position)
  }

  // ── YAML ───────────────────────────────────────────────────────────────────
  const gitSourcesForYaml = edges
    .filter(e => gitBlocks.some(g => g.id === e.source))
    .map(e => {
      const git = gitBlocks.find(g => g.id === e.source)!
      return { serviceId: e.target, repoUrl: git.repoUrl, branch: git.branch }
    })
  const yaml = generateComposeYaml(blocks, edges, projectName, networkBlocks, gitSourcesForYaml, cfBlocks)

  // ── Selected block ─────────────────────────────────────────────────────────
  const selectedBlock = blocks.find(b => b.id === selectedId)
  const selectedEntry = selectedBlock ? catalogEntryFor(selectedBlock.catalogId) : null

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#0a0f1e', color: '#f1f5f9', overflow: 'hidden' }}>

      {/* ── Toolbar ──────────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px',
        borderBottom: '1px solid #334155', background: '#0f172a', flexShrink: 0,
        boxShadow: '0 2px 8px #000a',
      }}>
        <span style={{ fontWeight: 700, fontSize: 16 }}>🧱 Environment Builder</span>
        <input
          value={projectName}
          onChange={e => setProjectName(e.target.value)}
          placeholder="Nom du projet"
          style={{
            background: '#1e293b', border: '1px solid #334155', borderRadius: 6,
            color: '#f1f5f9', padding: '5px 12px', fontSize: 13, width: 200,
          }}
        />
        <div style={{ flex: 1 }} />

        {blocks.length === 0 && networkBlocks.length === 0 && gitBlocks.length === 0 && cfBlocks.length === 0 && (
          <span style={{ color: '#64748b', fontSize: 12 }}>← Glissez un service dans le canvas</span>
        )}

        <button
          onClick={() => setShowGitHubConnect(true)}
          style={{
            background: githubPat ? '#052e16' : '#1e293b',
            border: `1px solid ${githubPat ? '#166534' : '#334155'}`,
            borderRadius: 8, color: githubPat ? '#86efac' : '#94a3b8',
            padding: '7px 14px', fontSize: 12, fontWeight: 600,
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
          }}
        >{githubPat ? '🐙 GitHub ✓' : '🐙 Connecter GitHub'}</button>

        <button
          onClick={() => handleAddGit()}
          style={{
            background: '#7c3aed', border: '1px solid #a78bfa', borderRadius: 8,
            color: '#fff', padding: '7px 16px', fontSize: 13, fontWeight: 600,
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
            boxShadow: '0 1px 4px #7c3aed44', transition: 'background 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = '#8b5cf6')}
          onMouseLeave={e => (e.currentTarget.style.background = '#7c3aed')}
        >🐙 Git</button>

        <button
          onClick={() => handleAddNetwork()}
          style={{
            background: '#059669', border: '1px solid #34d399', borderRadius: 8,
            color: '#fff', padding: '7px 16px', fontSize: 13, fontWeight: 600,
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
            boxShadow: '0 1px 4px #05966944', transition: 'background 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = '#10b981')}
          onMouseLeave={e => (e.currentTarget.style.background = '#059669')}
        >🌐 Réseau</button>

        <button
          onClick={() => handleAddCloudflare()}
          style={{
            background: '#7c2d12', border: '1px solid #F6821F', borderRadius: 8,
            color: '#fed7aa', padding: '7px 16px', fontSize: 13, fontWeight: 600,
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
            boxShadow: '0 1px 4px #F6821F44', transition: 'background 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = '#9a3412')}
          onMouseLeave={e => (e.currentTarget.style.background = '#7c2d12')}
        >☁️ Tunnel</button>

        <button
          onClick={() => setShowYaml(true)}
          disabled={blocks.length === 0 && cfBlocks.length === 0}
          style={{
            background: blocks.length === 0 && cfBlocks.length === 0 ? '#1e293b' : '#2563eb',
            border: `1px solid ${blocks.length === 0 && cfBlocks.length === 0 ? '#334155' : '#60a5fa'}`,
            borderRadius: 8, color: blocks.length === 0 && cfBlocks.length === 0 ? '#475569' : '#fff',
            padding: '7px 16px', fontSize: 13, fontWeight: 600,
            cursor: blocks.length === 0 && cfBlocks.length === 0 ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 6,
            boxShadow: blocks.length === 0 && cfBlocks.length === 0 ? 'none' : '0 1px 4px #2563eb44',
            transition: 'background 0.15s',
          }}
          onMouseEnter={e => { if (blocks.length > 0 || cfBlocks.length > 0) e.currentTarget.style.background = '#3b82f6' }}
          onMouseLeave={e => { if (blocks.length > 0 || cfBlocks.length > 0) e.currentTarget.style.background = '#2563eb' }}
        >📄 YAML</button>

        <button
          onClick={handleDeploy}
          disabled={(blocks.length === 0 && cfBlocks.length === 0) || deploying}
          style={{
            background: (blocks.length === 0 && cfBlocks.length === 0) || deploying ? '#1e293b' : '#16a34a',
            border: `1px solid ${(blocks.length === 0 && cfBlocks.length === 0) || deploying ? '#334155' : '#4ade80'}`,
            borderRadius: 8, color: (blocks.length === 0 && cfBlocks.length === 0) || deploying ? '#475569' : '#fff',
            padding: '7px 20px', fontSize: 13, fontWeight: 600,
            cursor: (blocks.length === 0 && cfBlocks.length === 0) || deploying ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 6,
            boxShadow: (blocks.length === 0 && cfBlocks.length === 0) || deploying ? 'none' : '0 1px 4px #16a34a44',
            transition: 'background 0.15s',
          }}
          onMouseEnter={e => { if ((blocks.length > 0 || cfBlocks.length > 0) && !deploying) e.currentTarget.style.background = '#22c55e' }}
          onMouseLeave={e => { if ((blocks.length > 0 || cfBlocks.length > 0) && !deploying) e.currentTarget.style.background = '#16a34a' }}
        >{deploying ? '⏳ Déploiement…' : '🚀 Déployer'}</button>
      </div>

      {/* ── Deploy result banner ─────────────────────────────────────────── */}
      {deployResult && (
        <div style={{
          padding: '8px 16px', fontSize: 13, background: deployResult.errors.length > 0 ? '#450a0a' : '#052e16',
          borderBottom: '1px solid #1e293b', flexShrink: 0,
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          {deployResult.errors.length === 0 ? (
            <span style={{ color: '#86efac' }}>✅ Déployé : {deployResult.created.join(', ')}</span>
          ) : (
            <>
              <span style={{ color: '#f87171' }}>❌ Erreurs : {deployResult.errors.join(' | ')}</span>
              {deployResult.created.length > 0 && (
                <span style={{ color: '#86efac' }}>Créés : {deployResult.created.join(', ')}</span>
              )}
            </>
          )}
          <button onClick={() => setDeployResult(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {/* ── Main area ────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
        <ServiceCatalogPanel onAdd={handleAddService} onAddPreset={handleAddPreset} />

        <div style={{ flex: 1, position: 'relative' }} onDragOver={onDragOver} onDrop={onDrop}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onEdgesDelete={onEdgesDelete}
            fitView
            style={{ background: '#0a0f1e' }}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#1e293b" gap={24} />
            <Controls style={{ background: '#0f172a', border: '1px solid #1e293b' }} />
            <MiniMap
              nodeColor={n => {
                if (n.type === 'networkNode') return '#10b981'
                if (n.type === 'gitNode') return '#7c3aed'
                if (n.type === 'cloudflareNode') return '#F6821F'
                const block = blocks.find(b => b.id === n.id)
                if (!block) return '#334155'
                return catalogEntryFor(block.catalogId).color
              }}
              style={{ background: '#0f172a', border: '1px solid #1e293b' }}
            />
          {blocks.length === 0 && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              pointerEvents: 'none', zIndex: 0,
            }}>
              <div style={{ textAlign: 'center', color: '#334155' }}>
                <div style={{ fontSize: 48, marginBottom: 12 }}>🧩</div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>Canvas vide</div>
                <div style={{ fontSize: 13, marginTop: 4 }}>Glissez un service depuis le panneau gauche, ou cliquez dessus</div>
              </div>
            </div>
          )}

          </ReactFlow>

          {/* Config drawer (absolute inside canvas area) */}
          {selectedBlock && selectedEntry && (
            <ServiceConfigDrawer
              block={selectedBlock}
              onUpdate={handleUpdateBlock}
              onClose={() => setSelectedId(null)}
              onDelete={handleDeleteSelected}
              catalogColor={selectedEntry.color}
              catalogIcon={selectedEntry.icon}
              suggestsArtifact={selectedEntry.suggestsArtifact}
              artifactType={selectedEntry.artifactType}
            />
          )}
        </div>
      </div>

      {/* ── YAML modal ───────────────────────────────────────────────────── */}
      {showYaml && (
        <YamlPreviewModal
          yaml={yaml}
          projectName={projectName}
          onClose={() => setShowYaml(false)}
        />
      )}

      {showGitHubConnect && (
        <GitHubConnectModal
          onClose={() => setShowGitHubConnect(false)}
          onPatChange={pat => { saveGithubPat(pat); setShowGitHubConnect(false) }}
        />
      )}

      {gitPickerId && githubPat && (
        <GitRepoPickerModal
          pat={githubPat}
          onConfirm={(repoUrl, branch, detected) => {
            const git = gitBlocks.find(g => g.id === gitPickerId)
            if (git) {
              const updated: GitBlock = {
                ...git, repoUrl, branch, pat: githubPat,
                ...(detected ? {
                  detectedType: detected.type,
                  detectedLabel: detected.label,
                  detectedPort: detected.port,
                  detectedDescription: detected.description,
                  detectedColor: detected.color,
                  detectedIcon: detected.icon,
                } : {}),
              }
              handleUpdateGit(updated)
              if (detected && detected.type !== 'unknown') {
                handleAutoConfigFromGit(gitPickerId, detected)
              }
            }
            setGitPickerId(null)
          }}
          onClose={() => setGitPickerId(null)}
        />
      )}
    </div>
  )
}

export default function EnvironmentBuilder() {
  return (
    <ReactFlowProvider>
      <EnvironmentBuilderInner />
    </ReactFlowProvider>
  )
}

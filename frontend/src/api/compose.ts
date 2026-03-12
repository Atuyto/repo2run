import type { ServiceBlock } from '../types'

export interface DeployResult {
  created: string[]
  errors: string[]
}

export async function deployCompose(
  projectName: string,
  services: Omit<ServiceBlock, 'artifact'>[],
  artifactFiles: Map<string, File>,
  networkDefs?: Array<{ name: string; driver: string; external?: boolean }>,
  githubSources?: Array<{ serviceId: string; repoUrl: string; branch: string; pat?: string }>,
  canvasState?: object,
): Promise<DeployResult> {
  const token = localStorage.getItem('token')
  const form = new FormData()
  form.append('config', JSON.stringify({ projectName, services, networkDefs, githubSources, canvasState }))
  for (const [serviceId, file] of artifactFiles.entries()) {
    form.append(`artifact-${serviceId}`, file, file.name)
  }
  const res = await fetch('/api/compose/deploy', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(text || `HTTP ${res.status}`)
  }
  return res.json()
}

export async function getCanvasState(projectName: string): Promise<object | null> {
  const token = localStorage.getItem('token')
  const res = await fetch(`/api/compose/state/${encodeURIComponent(projectName)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) return null
  return res.json()
}

export interface ProjectSourceService {
  build?: string
  image?: string
  env?: Record<string, string>
  ports?: string[]
  volumes?: string[]
  networks?: string[]
  restartPolicy?: string
}

export async function getProjectSource(projectName: string): Promise<Record<string, ProjectSourceService> | null> {
  const token = localStorage.getItem('token')
  const res = await fetch(`/api/compose/project-source/${encodeURIComponent(projectName)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) return null
  return res.json()
}

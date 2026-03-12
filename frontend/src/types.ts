// ─── Docker container types ───────────────────────────────────────────────────
export interface DockerContainer {
  Id: string
  Names: string[]
  Image: string
  ImageID: string
  Command: string
  Created: number
  Status: string
  State: string
  Ports: DockerPort[]
  Labels: Record<string, string>
  Mounts: DockerMount[]
  HostConfig: { NetworkMode: string }
  NetworkSettings: { Networks: Record<string, unknown> }
}

export interface DockerPort {
  IP?: string
  PrivatePort: number
  PublicPort?: number
  Type: string
}

export interface DockerMount {
  Type: string
  Source: string
  Destination: string
  Mode: string
  RW: boolean
}

// ─── Docker image types ───────────────────────────────────────────────────────
export interface DockerImage {
  Id: string
  RepoTags: string[] | null
  RepoDigests: string[] | null
  Size: number
  Created: number
  Containers: number
}

// ─── Stats ────────────────────────────────────────────────────────────────────
export interface ContainerStats {
  cpuPercent: number
  memUsage: number
  memLimit: number
  memPercent: number
  netRx: number
  netTx: number
}

// ─── User ─────────────────────────────────────────────────────────────────────
export interface User {
  id: number
  username: string
  role: 'admin' | 'viewer'
  created_at: string
}

// ─── Template ─────────────────────────────────────────────────────────────────
export interface ContainerTemplate {
  id: string
  name: string
  description: string
  icon: string
  image: string
  defaultPorts: PortMapping[]
  envVars: EnvVarDef[]
  volumes: VolumeDef[]
  cmd?: string[]
}

export interface PortMapping {
  container: number
  host: number
  protocol: 'tcp' | 'udp'
}

export interface EnvVarDef {
  key: string
  description: string
  required: boolean
  defaultValue?: string
  secret?: boolean
}

export interface VolumeDef {
  container: string
  description: string
}

// ─── Container create payload ─────────────────────────────────────────────────
export interface CreateContainerPayload {
  name?: string
  image: string
  ports: PortMappingInput[]
  envVars: EnvVarInput[]
  volumes: VolumeInput[]
  restartPolicy: 'no' | 'always' | 'unless-stopped' | 'on-failure'
  cmd?: string[]
  network?: string
}

// ─── Stack types ──────────────────────────────────────────────────────────────
export interface StackVar {
  key: string
  description: string
  required: boolean
  defaultValue?: string
  secret?: boolean
}

export interface StackServiceDef {
  role: string
  image: string
  ports: Array<{ container: number; host: number; hostVar?: string; protocol: 'tcp' | 'udp' }>
  volumes: Array<{ container: string; description: string }>
}

export interface StackTemplate {
  id: string
  name: string
  description: string
  icon: string
  stackVars: StackVar[]
  services: StackServiceDef[]
}

// ─── Environment Builder types ───────────────────────────────────────────────
export interface ArtifactInfo {
  fileName: string
  fileObject: File
  javaVersion?: string
}

export interface BuilderPortMapping {
  host: number
  container: number
  protocol: 'tcp' | 'udp'
}

export interface BuilderEnvVar {
  key: string
  value: string
}

export interface BuilderVolume {
  host: string
  container: string
}

export interface NetworkBlock {
  id: string
  name: string
  driver: 'bridge' | 'overlay' | 'host' | 'none'
  external?: boolean
}

export interface GitBlock {
  id: string
  name: string
  repoUrl: string
  branch: string
  pat?: string
  detectedType?: string
  detectedLabel?: string
  detectedPort?: number
  detectedDescription?: string
  detectedColor?: string
  detectedIcon?: string
}

export interface ServiceBlock {
  id: string
  catalogId: string
  name: string
  image: string
  ports: BuilderPortMapping[]
  envVars: BuilderEnvVar[]
  volumes: BuilderVolume[]
  dependsOn: string[]   // IDs of other ServiceBlocks
  networks: string[]    // IDs of NetworkBlocks this service belongs to
  restartPolicy: 'no' | 'always' | 'unless-stopped' | 'on-failure'
  artifact?: ArtifactInfo
  buildContext?: boolean
  command?: string[]    // Optional CMD override (e.g. cloudflared tunnel run)
}

export interface CloudflareBlock {
  id: string
  domain: string        // Informational — helps user identify what is exposed
  tunnelToken: string   // TUNNEL_TOKEN env var passed to cloudflared
}

export interface ServiceCatalogEntry {
  id: string
  label: string
  icon: string
  color: string
  defaultImage: string
  defaultPorts: BuilderPortMapping[]
  defaultEnvVars: BuilderEnvVar[]
  suggestsArtifact?: boolean
  artifactType?: 'jar' | 'zip' | 'py'
  waitForReady?: boolean
}

export interface ComposeDeployPayload {
  projectName: string
  services: Omit<ServiceBlock, 'artifact'>[]
  networkDefs?: Array<{ name: string; driver: string; external?: boolean }>
  githubSources?: Array<{ serviceId: string; repoUrl: string; branch: string; pat?: string }>
}

export interface DeployStackPayload {
  templateId: string
  stackName: string
  vars: Record<string, string>
}

export interface DockerNetwork {
  Id: string
  Name: string
  Driver: string
  Scope: string
  Internal: boolean
  Containers: number
}

export interface PortMappingInput {
  container: number
  host: number
  protocol: 'tcp' | 'udp'
}

export interface EnvVarInput {
  key: string
  value: string
}

export interface VolumeInput {
  host: string
  container: string
}

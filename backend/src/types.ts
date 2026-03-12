export interface User {
  id: number
  username: string
  role: 'admin' | 'viewer'
  created_at: string
}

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

// ─── Stack types ──────────────────────────────────────────────────────────────
export interface StackVar {
  key: string
  description: string
  required: boolean
  defaultValue?: string
  secret?: boolean
}

/** A single env-var entry within a stack service, resolved at deploy time */
export interface StackEnvEntry {
  key: string
  stackVar?: string        // value = vars[stackVar]
  literal?: string         // fixed string (may contain {stackName})
  serviceRef?: string      // value = {stackName}-{serviceRef role}
  serviceRefPrefix?: string
  serviceRefSuffix?: string
  serviceRefVar?: string   // appends vars[serviceRefVar] after the ref (for JDBC path)
}

export interface StackServicePort {
  container: number
  host: number
  hostVar?: string         // override host port from a stackVar
  protocol: 'tcp' | 'udp'
}

export interface StackServiceDef {
  role: string
  image: string
  imageVar?: string        // override image from a stackVar
  ports: StackServicePort[]
  volumes: VolumeDef[]
  cmd?: string[]
  env: StackEnvEntry[]
}

export interface StackTemplate {
  id: string
  name: string
  description: string
  icon: string
  stackVars: StackVar[]
  services: StackServiceDef[]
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

export interface ContainerStats {
  cpuPercent: number
  memUsage: number
  memLimit: number
  memPercent: number
  netRx: number
  netTx: number
}

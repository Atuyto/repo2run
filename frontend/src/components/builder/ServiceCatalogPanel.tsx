import type { ServiceCatalogEntry, BuilderPortMapping, BuilderEnvVar } from '../../types'

export const SERVICE_CATALOG: ServiceCatalogEntry[] = [
  { id: 'postgres',    label: 'PostgreSQL',  icon: '🐘', color: '#336791', defaultImage: 'postgres:17-alpine',          defaultPorts: [{ host: 5432,  container: 5432,  protocol: 'tcp' }], defaultEnvVars: [{ key: 'POSTGRES_PASSWORD', value: '' }], waitForReady: true },
  { id: 'mysql',       label: 'MySQL',       icon: '🐬', color: '#4479A1', defaultImage: 'mysql:8',                     defaultPorts: [{ host: 3306,  container: 3306,  protocol: 'tcp' }], defaultEnvVars: [{ key: 'MYSQL_ROOT_PASSWORD', value: '' }], waitForReady: true },
  { id: 'mongodb',     label: 'MongoDB',     icon: '🍃', color: '#4DB33D', defaultImage: 'mongo:7',                     defaultPorts: [{ host: 27017, container: 27017, protocol: 'tcp' }], defaultEnvVars: [], waitForReady: true },
  { id: 'nginx',       label: 'Nginx',       icon: '🌐', color: '#009639', defaultImage: 'nginx:alpine',                defaultPorts: [{ host: 80,    container: 80,    protocol: 'tcp' }], defaultEnvVars: [] },
  { id: 'node',        label: 'Node.js',     icon: '💚', color: '#339933', defaultImage: 'node:20-alpine',              defaultPorts: [{ host: 3000,  container: 3000,  protocol: 'tcp' }], defaultEnvVars: [] },
  { id: 'python',      label: 'Python',      icon: '🐍', color: '#3776AB', defaultImage: 'python:3.12-alpine',          defaultPorts: [{ host: 8000,  container: 8000,  protocol: 'tcp' }], defaultEnvVars: [], suggestsArtifact: true, artifactType: 'py' },
  { id: 'spring-boot', label: 'Spring Boot', icon: '🌱', color: '#6DB33F', defaultImage: 'eclipse-temurin:21-jre-alpine', defaultPorts: [{ host: 8080, container: 8080,  protocol: 'tcp' }], defaultEnvVars: [], suggestsArtifact: true, artifactType: 'jar' },
  { id: 'php',         label: 'PHP',         icon: '🐘', color: '#777BB4', defaultImage: 'php:8.3-apache',              defaultPorts: [{ host: 8080,  container: 80,    protocol: 'tcp' }], defaultEnvVars: [] },
  { id: 'wordpress',   label: 'WordPress',   icon: '📝', color: '#21759B', defaultImage: 'wordpress:latest',            defaultPorts: [{ host: 8080,  container: 80,    protocol: 'tcp' }], defaultEnvVars: [{ key: 'WORDPRESS_DB_HOST', value: '' }, { key: 'WORDPRESS_DB_PASSWORD', value: '' }] },
  { id: 'nextcloud',   label: 'Nextcloud',   icon: '☁️', color: '#0082C9', defaultImage: 'nextcloud:28-apache',         defaultPorts: [{ host: 8080,  container: 80,    protocol: 'tcp' }], defaultEnvVars: [{ key: 'NEXTCLOUD_ADMIN_USER', value: 'admin' }, { key: 'NEXTCLOUD_ADMIN_PASSWORD', value: '' }] },
  { id: 'adminer',     label: 'Adminer',     icon: '🗃️', color: '#34D058', defaultImage: 'adminer:latest',              defaultPorts: [{ host: 8081,  container: 8080,  protocol: 'tcp' }], defaultEnvVars: [] },
  { id: 'grafana',     label: 'Grafana',     icon: '📊', color: '#F46800', defaultImage: 'grafana/grafana:latest',      defaultPorts: [{ host: 3000,  container: 3000,  protocol: 'tcp' }], defaultEnvVars: [{ key: 'GF_SECURITY_ADMIN_PASSWORD', value: 'admin' }] },
  { id: 'apache',      label: 'Apache',      icon: '🪶', color: '#D22128', defaultImage: 'httpd:alpine',                defaultPorts: [{ host: 80,    container: 80,    protocol: 'tcp' }], defaultEnvVars: [] },
  { id: 'custom',      label: 'Custom',      icon: '📦', color: '#6B7280', defaultImage: '',                            defaultPorts: [], defaultEnvVars: [], suggestsArtifact: true, artifactType: 'zip' },
]

interface PresetService {
  catalogId: string
  name: string
  image: string
  ports: BuilderPortMapping[]
  envVars: BuilderEnvVar[]
  restartPolicy: 'no' | 'always' | 'unless-stopped' | 'on-failure'
  offsetX: number
  offsetY: number
}

export interface Preset {
  id: string
  label: string
  icon: string
  description: string
  services: PresetService[]
  edges: Array<{ sourceIndex: number; targetIndex: number }>
}

export const PRESETS: Preset[] = [
  {
    id: 'wordpress-mysql', label: 'WordPress', icon: '📝', description: 'Blog CMS + MySQL',
    services: [
      { catalogId: 'mysql',     name: 'mysql',     image: 'mysql:8',                 ports: [{ host: 3306, container: 3306, protocol: 'tcp' }], envVars: [{ key: 'MYSQL_ROOT_PASSWORD', value: 'rootpass' }, { key: 'MYSQL_DATABASE', value: 'wordpress' }, { key: 'MYSQL_USER', value: 'wordpress' }, { key: 'MYSQL_PASSWORD', value: 'wordpress' }], restartPolicy: 'unless-stopped', offsetX: 0,   offsetY: 0 },
      { catalogId: 'wordpress', name: 'wordpress', image: 'wordpress:latest',         ports: [{ host: 8080, container: 80,   protocol: 'tcp' }], envVars: [{ key: 'WORDPRESS_DB_USER', value: 'wordpress' }, { key: 'WORDPRESS_DB_PASSWORD', value: 'wordpress' }, { key: 'WORDPRESS_DB_NAME', value: 'wordpress' }], restartPolicy: 'unless-stopped', offsetX: 380, offsetY: 0 },
    ],
    edges: [{ sourceIndex: 0, targetIndex: 1 }],
  },
  {
    id: 'nextcloud-postgres', label: 'Nextcloud', icon: '☁️', description: 'Cloud perso + PostgreSQL',
    services: [
      { catalogId: 'postgres',  name: 'postgres',  image: 'postgres:17-alpine',       ports: [{ host: 5432, container: 5432, protocol: 'tcp' }], envVars: [{ key: 'POSTGRES_DB', value: 'nextcloud' }, { key: 'POSTGRES_USER', value: 'nextcloud' }, { key: 'POSTGRES_PASSWORD', value: 'nextcloud' }], restartPolicy: 'unless-stopped', offsetX: 0,   offsetY: 0 },
      { catalogId: 'nextcloud', name: 'nextcloud', image: 'nextcloud:28-apache',       ports: [{ host: 8080, container: 80,   protocol: 'tcp' }], envVars: [{ key: 'NEXTCLOUD_ADMIN_USER', value: 'admin' }, { key: 'NEXTCLOUD_ADMIN_PASSWORD', value: 'admin' }], restartPolicy: 'unless-stopped', offsetX: 380, offsetY: 0 },
    ],
    edges: [{ sourceIndex: 0, targetIndex: 1 }],
  },
  {
    id: 'spring-postgres', label: 'Spring Boot + PG', icon: '🌱', description: 'API Java + PostgreSQL',
    services: [
      { catalogId: 'postgres',    name: 'postgres',    image: 'postgres:17-alpine',           ports: [{ host: 5432, container: 5432, protocol: 'tcp' }], envVars: [{ key: 'POSTGRES_DB', value: 'myapp' }, { key: 'POSTGRES_USER', value: 'myapp' }, { key: 'POSTGRES_PASSWORD', value: 'myapp' }], restartPolicy: 'unless-stopped', offsetX: 0,   offsetY: 0 },
      { catalogId: 'spring-boot', name: 'spring-boot', image: 'eclipse-temurin:21-jre-alpine', ports: [{ host: 8080, container: 8080, protocol: 'tcp' }], envVars: [], restartPolicy: 'unless-stopped', offsetX: 380, offsetY: 0 },
    ],
    edges: [{ sourceIndex: 0, targetIndex: 1 }],
  },
  {
    id: 'mean-stack', label: 'MEAN Stack', icon: '⚡', description: 'MongoDB + Node.js',
    services: [
      { catalogId: 'mongodb', name: 'mongodb', image: 'mongo:7',        ports: [{ host: 27017, container: 27017, protocol: 'tcp' }], envVars: [], restartPolicy: 'unless-stopped', offsetX: 0,   offsetY: 0 },
      { catalogId: 'node',    name: 'api',     image: 'node:20-alpine', ports: [{ host: 3000,  container: 3000,  protocol: 'tcp' }], envVars: [], restartPolicy: 'unless-stopped', offsetX: 380, offsetY: 0 },
    ],
    edges: [{ sourceIndex: 0, targetIndex: 1 }],
  },
  {
    id: 'adminer-mysql', label: 'MySQL + Adminer', icon: '🗃️', description: 'Base de données + UI web',
    services: [
      { catalogId: 'mysql',    name: 'mysql',    image: 'mysql:8',        ports: [{ host: 3306, container: 3306, protocol: 'tcp' }], envVars: [{ key: 'MYSQL_ROOT_PASSWORD', value: 'root' }, { key: 'MYSQL_DATABASE', value: 'mydb' }], restartPolicy: 'unless-stopped', offsetX: 0,   offsetY: 0 },
      { catalogId: 'adminer', name: 'adminer',  image: 'adminer:latest', ports: [{ host: 8081, container: 8080, protocol: 'tcp' }], envVars: [], restartPolicy: 'unless-stopped', offsetX: 380, offsetY: 0 },
    ],
    edges: [{ sourceIndex: 0, targetIndex: 1 }],
  },
  {
    id: 'grafana-postgres', label: 'Grafana + PG', icon: '📊', description: 'Dashboards + PostgreSQL',
    services: [
      { catalogId: 'postgres', name: 'postgres', image: 'postgres:17-alpine',       ports: [{ host: 5432, container: 5432, protocol: 'tcp' }], envVars: [{ key: 'POSTGRES_DB', value: 'grafana' }, { key: 'POSTGRES_USER', value: 'grafana' }, { key: 'POSTGRES_PASSWORD', value: 'grafana' }], restartPolicy: 'unless-stopped', offsetX: 0,   offsetY: 0 },
      { catalogId: 'grafana',  name: 'grafana',  image: 'grafana/grafana:latest',    ports: [{ host: 3000, container: 3000, protocol: 'tcp' }], envVars: [{ key: 'GF_DATABASE_TYPE', value: 'postgres' }, { key: 'GF_DATABASE_NAME', value: 'grafana' }, { key: 'GF_DATABASE_USER', value: 'grafana' }, { key: 'GF_DATABASE_PASSWORD', value: 'grafana' }, { key: 'GF_SECURITY_ADMIN_PASSWORD', value: 'admin' }], restartPolicy: 'unless-stopped', offsetX: 380, offsetY: 0 },
    ],
    edges: [{ sourceIndex: 0, targetIndex: 1 }],
  },
]

interface Props {
  onAdd: (entry: ServiceCatalogEntry) => void
  onAddPreset: (preset: Preset) => void
}

export function ServiceCatalogPanel({ onAdd, onAddPreset }: Props) {
  return (
    <div style={{
      width: 210,
      background: '#0f172a',
      borderRight: '1px solid #1e293b',
      display: 'flex',
      flexDirection: 'column',
      overflowY: 'auto',
      overflowX: 'hidden',
      flexShrink: 0,
      height: '100%',
    }}>
      <div style={{ padding: '12px 12px 6px', fontWeight: 700, color: '#94a3b8', fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' }}>
        Services
      </div>
      {SERVICE_CATALOG.map(entry => (
        <button
          key={entry.id}
          draggable
          onDragStart={e => {
            e.dataTransfer.setData('application/repo2run-catalogid', entry.id)
            e.dataTransfer.effectAllowed = 'move'
          }}
          onClick={() => onAdd(entry)}
          title={`Glisser ou cliquer pour ajouter ${entry.label}`}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '5px 10px', background: 'transparent', border: 'none',
            color: '#f1f5f9', cursor: 'grab', textAlign: 'left',
            borderRadius: 6, margin: '1px 6px', transition: 'background 0.1s',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = '#1e293b')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{
            width: 26, height: 26, borderRadius: 7,
            background: entry.color + '22', border: `1px solid ${entry.color}44`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, flexShrink: 0,
          }}>
            {entry.icon}
          </span>
          <span style={{ fontSize: 12, fontWeight: 500 }}>{entry.label}</span>
        </button>
      ))}

      {/* ── Presets ────────────────────────────────────────────────────── */}
      <div style={{ padding: '12px 12px 6px', marginTop: 8, fontWeight: 700, color: '#94a3b8', fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', borderTop: '1px solid #1e293b' }}>
        Presets
      </div>
      {PRESETS.map(preset => (
        <button
          key={preset.id}
          onClick={() => onAddPreset(preset)}
          title={preset.description}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '6px 10px', background: 'transparent', border: 'none',
            color: '#f1f5f9', cursor: 'pointer', textAlign: 'left',
            borderRadius: 6, margin: '1px 6px', transition: 'background 0.1s',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = '#1e293b')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{
            width: 26, height: 26, borderRadius: 7,
            background: '#1e293b', border: '1px solid #334155',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 13, flexShrink: 0,
          }}>
            {preset.icon}
          </span>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{preset.label}</div>
            <div style={{ fontSize: 10, color: '#64748b', marginTop: 1 }}>{preset.description}</div>
          </div>
        </button>
      ))}
    </div>
  )
}

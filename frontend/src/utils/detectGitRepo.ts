export type RepoProjectType = 'java' | 'java-gradle' | 'python' | 'vite-spa' | 'node' | 'static' | 'compose' | 'unknown'

export interface DetectedComposeService {
  name: string
  image?: string
  buildContext?: string
  dockerfile?: string
  port?: number
  containerPort?: number
}

export interface DetectedRepoInfo {
  type: RepoProjectType
  label: string
  /** Matches a SERVICE_CATALOG id */
  catalogId: string
  port: number
  /** Exposed container port (may differ, e.g. nginx always on 80) */
  containerPort: number
  icon: string
  color: string
  description: string
  composeServices?: DetectedComposeService[]
}

interface GitHubContentEntry {
  name: string
  type: string
  path?: string
}

const UNKNOWN: DetectedRepoInfo = {
  type: 'unknown', label: 'Custom', catalogId: 'custom',
  port: 80, containerPort: 80, icon: '📦', color: '#64748b',
  description: 'Type non détecté — configurez le port manuellement',
}

const TYPE_MAP: Record<RepoProjectType, DetectedRepoInfo> = {
  java: {
    type: 'java', label: 'Java / Maven', catalogId: 'spring-boot',
    port: 8080, containerPort: 8080, icon: '🌱', color: '#6DB33F',
    description: 'Multi-stage Maven build → JRE 21 · port 8080',
  },
  'java-gradle': {
    type: 'java-gradle', label: 'Java / Gradle', catalogId: 'spring-boot',
    port: 8080, containerPort: 8080, icon: '🐘', color: '#02303A',
    description: 'Multi-stage Gradle build → JRE 21 · port 8080',
  },
  python: {
    type: 'python', label: 'Python', catalogId: 'python',
    port: 8000, containerPort: 8000, icon: '🐍', color: '#3776AB',
    description: 'pip install + python app.py · port 8000',
  },
  'vite-spa': {
    type: 'vite-spa', label: 'Vite / SPA', catalogId: 'nginx',
    port: 80, containerPort: 80, icon: '⚡', color: '#646cff',
    description: 'npm run build → nginx · port 80',
  },
  node: {
    type: 'node', label: 'Node.js', catalogId: 'node',
    port: 3000, containerPort: 3000, icon: '💚', color: '#339933',
    description: 'npm start · port 3000',
  },
  static: {
    type: 'static', label: 'Site statique', catalogId: 'nginx',
    port: 80, containerPort: 80, icon: '🌐', color: '#009639',
    description: 'Fichiers HTML/CSS/JS servis par nginx · port 80',
  },
  compose: {
    type: 'compose', label: 'Docker Compose', catalogId: 'custom',
    port: 80, containerPort: 80, icon: '🐳', color: '#0ea5e9',
    description: 'docker-compose.yml détecté à la racine',
  },
  unknown: UNKNOWN,
}

function parseComposeServices(raw: string): DetectedComposeService[] {
  const lines = raw.replace(/\r/g, '').split('\n')
  const services: DetectedComposeService[] = []
  let inServices = false
  let current: DetectedComposeService | null = null
  let inPorts = false
  let inBuildObject = false

  const pushCurrent = () => {
    if (current) services.push(current)
    current = null
  }

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    // Root-level key
    if (!line.startsWith(' ')) {
      if (trimmed === 'services:') {
        inServices = true
        continue
      }
      if (inServices) {
        pushCurrent()
        break
      }
      continue
    }
    if (!inServices) continue

    // Service declaration at indentation level 2: "  backend:"
    const serviceMatch = line.match(/^\s{2}([A-Za-z0-9._-]+):\s*$/)
    if (serviceMatch) {
      pushCurrent()
      current = { name: serviceMatch[1] }
      inPorts = false
      inBuildObject = false
      continue
    }
    if (!current) continue

    // New top-level service property, reset nested states
    if (/^\s{4}[A-Za-z0-9._-]+:\s*/.test(line)) {
      inPorts = false
      inBuildObject = false
    }

    const imageMatch = line.match(/^\s{4}image:\s*(.+)$/)
    if (imageMatch) {
      current.image = imageMatch[1].replace(/^['"]|['"]$/g, '').trim()
      continue
    }

    const buildStringMatch = line.match(/^\s{4}build:\s*(.+)$/)
    if (buildStringMatch) {
      const value = buildStringMatch[1].trim()
      if (value) {
        current.buildContext = value.replace(/^['"]|['"]$/g, '')
      } else {
        inBuildObject = true
      }
      continue
    }

    if (inBuildObject) {
      const buildContextMatch = line.match(/^\s{6}context:\s*(.+)$/)
      if (buildContextMatch) {
        current.buildContext = buildContextMatch[1].replace(/^['"]|['"]$/g, '').trim()
        continue
      }
      const dockerfileMatch = line.match(/^\s{6}dockerfile:\s*(.+)$/)
      if (dockerfileMatch) {
        current.dockerfile = dockerfileMatch[1].replace(/^['"]|['"]$/g, '').trim()
        continue
      }
    }

    if (/^\s{4}ports:\s*$/.test(line)) {
      inPorts = true
      continue
    }

    if (inPorts) {
      const portItem = line.match(/^\s{6}-\s*["']?([^"']+)["']?\s*$/)
      if (!portItem) continue
      const value = portItem[1].trim()
      const main = value.split('/')[0]
      const parts = main.split(':')
      if (parts.length >= 2) {
        const host = Number(parts[parts.length - 2])
        const container = Number(parts[parts.length - 1])
        if (Number.isFinite(host) && Number.isFinite(container)) {
          current.port = host
          current.containerPort = container
        }
      }
    }
  }

  pushCurrent()
  return services
}

/** Probe GitHub API root directory to detect the project type. Works for public repos without PAT. */
export async function detectRepoType(
  repoUrl: string,
  pat?: string,
  branch = 'main',
): Promise<DetectedRepoInfo> {
  const match = repoUrl.replace(/\.git$/, '').match(/github\.com[/:]([^/]+)\/([^/]+)/)
  if (!match) return UNKNOWN

  const [, owner, repo] = match
  const headers: HeadersInit = { Accept: 'application/vnd.github+json' }
  if (pat) headers['Authorization'] = `Bearer ${pat}`

  const ref = branch.trim() || 'main'

  const fetchDir = async (dir = ''): Promise<GitHubContentEntry[] | null> => {
    const encoded = dir ? `/${dir.split('/').map(encodeURIComponent).join('/')}` : ''
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents${encoded}?ref=${encodeURIComponent(ref)}`,
      { headers },
    )
    if (!res.ok) return null
    const data = await res.json()
    return Array.isArray(data) ? data as GitHubContentEntry[] : null
  }

  const detectFromEntries = (files: GitHubContentEntry[]): DetectedRepoInfo | null => {
    const names = new Set(files.map(f => f.name.toLowerCase()))

    if (names.has('build.gradle.kts') || names.has('build.gradle')) return TYPE_MAP['java-gradle']
    if (names.has('pom.xml')) return TYPE_MAP['java']
    if (names.has('requirements.txt') || names.has('setup.py') || names.has('pyproject.toml'))
      return TYPE_MAP['python']
    if (
      names.has('vite.config.ts') || names.has('vite.config.js') ||
      names.has('vite.config.mts') || names.has('angular.json') ||
      names.has('nuxt.config.ts') || names.has('next.config.js') || names.has('next.config.ts')
    ) return TYPE_MAP['vite-spa']
    if (names.has('package.json')) return TYPE_MAP['node']
    if (names.has('index.html') || [...names].some(n => n.endsWith('.html')))
      return TYPE_MAP['static']

    return null
  }

  try {
    const rootEntries = await fetchDir()
    if (!rootEntries) return UNKNOWN

    const rootNames = new Set(rootEntries.map(f => f.name.toLowerCase()))
    const rootComposeFile =
      rootEntries.find(f => {
        const n = f.name.toLowerCase()
        return n === 'docker-compose.yml' || n === 'docker-compose.yaml' || n === 'compose.yml' || n === 'compose.yaml'
      })?.name

    // Priority: if a root compose exists, use it instead of monorepo heuristics.
    if (rootComposeFile) {
      try {
        const composeRes = await fetch(
          `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(rootComposeFile)}?ref=${encodeURIComponent(ref)}`,
          { headers },
        )
        if (composeRes.ok) {
          const composeData = await composeRes.json()
          const raw = atob((composeData.content ?? '').replace(/\n/g, ''))
          const composeServices = parseComposeServices(raw)
          if (composeServices.length > 0) {
            return {
              ...TYPE_MAP.compose,
              description: `${rootComposeFile} détecté (${composeServices.length} service${composeServices.length > 1 ? 's' : ''})`,
              composeServices,
            }
          }
        }
      } catch { /* fallback below */ }

      return {
        ...TYPE_MAP.compose,
        description: `${rootComposeFile} détecté à la racine`,
      }
    }

    const rootDetection = detectFromEntries(rootEntries)
    if (rootDetection) {
      if (rootDetection.type === 'node') {
        // Try to fetch package.json to refine Node vs Vite-like SPA
        try {
          const pjRes = await fetch(
            `https://api.github.com/repos/${owner}/${repo}/contents/package.json?ref=${encodeURIComponent(ref)}`,
            { headers },
          )
          if (pjRes.ok) {
            const pjData = await pjRes.json()
            const content = atob(pjData.content.replace(/\n/g, ''))
            const pkg = JSON.parse(content)
            if (pkg.scripts?.build) return TYPE_MAP['vite-spa']
          }
        } catch { /* fallback to node */ }
      }
      return rootDetection
    }

    // Monorepo fallback: inspect first-level directories for app markers.
    const firstLevelDirs = rootEntries.filter(f => f.type === 'dir').map(f => f.path ?? f.name)
    for (const dir of firstLevelDirs) {
      const entries = await fetchDir(dir)
      if (!entries) continue
      const detected = detectFromEntries(entries)
      if (detected) return detected
    }

  } catch { /* network error */ }

  return UNKNOWN
}

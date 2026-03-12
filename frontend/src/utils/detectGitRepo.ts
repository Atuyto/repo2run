export type RepoProjectType = 'java' | 'java-gradle' | 'python' | 'vite-spa' | 'node' | 'static' | 'unknown'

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
  unknown: UNKNOWN,
}

/** Probe GitHub API root directory to detect the project type. Works for public repos without PAT. */
export async function detectRepoType(
  repoUrl: string,
  pat?: string,
): Promise<DetectedRepoInfo> {
  const match = repoUrl.replace(/\.git$/, '').match(/github\.com[/:]([^/]+)\/([^/]+)/)
  if (!match) return UNKNOWN

  const [, owner, repo] = match
  const headers: HeadersInit = { Accept: 'application/vnd.github+json' }
  if (pat) headers['Authorization'] = `Bearer ${pat}`

  try {
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents`,
      { headers },
    )
    if (!res.ok) return UNKNOWN
    const files: { name: string; type: string }[] = await res.json()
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
    if (names.has('package.json')) {
      // Try to fetch package.json to check for build script
      try {
        const pjRes = await fetch(
          `https://api.github.com/repos/${owner}/${repo}/contents/package.json`,
          { headers },
        )
        if (pjRes.ok) {
          const pjData = await pjRes.json()
          const content = atob(pjData.content.replace(/\n/g, ''))
          const pkg = JSON.parse(content)
          if (pkg.scripts?.build) return TYPE_MAP['vite-spa']
        }
      } catch { /* fallback to node */ }
      return TYPE_MAP['node']
    }
    if (names.has('index.html') || [...names].some(n => n.endsWith('.html')))
      return TYPE_MAP['static']
  } catch { /* network error */ }

  return UNKNOWN
}

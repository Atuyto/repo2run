import { Router } from 'express'
import path from 'path'
import fs from 'fs'
import os from 'os'
import { execSync } from 'child_process'
import docker from '../services/docker'
import { adminOnly } from '../middleware/auth'
import { getDb } from '../db/database'
import yaml from 'js-yaml'

const router = Router()

// The compose project name of this app itself — redeploying it requires special handling
const SELF_PROJECT = (process.env.COMPOSE_PROJECT_NAME ?? 'repo2run').toLowerCase()

// eslint-disable-next-line @typescript-eslint/no-require-imports
const multer = require('multer')
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 300 * 1024 * 1024 } })

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function pullIfMissing(image: string) {
  try { await docker.getImage(image).inspect() } catch {
    await new Promise<void>((resolve, reject) => {
      docker.pull(image, (err: any, stream: any) => {
        if (err) return reject(err)
        docker.modem.followProgress(stream, (e: any) => e ? reject(e) : resolve())
      })
    })
  }
}

async function ensureNetwork(name: string, driver = 'bridge') {
  try { await docker.createNetwork({ Name: name, Driver: driver }) } catch { /* already exists */ }
}

async function waitForServiceReady(containerName: string, serviceId: string) {
  const cmds: Record<string, string[]> = {
    postgres: ['pg_isready', '-q'],
    mysql: ['mysqladmin', 'ping', '-h', '127.0.0.1', '--silent'],
    mongodb: ['mongosh', '--quiet', '--eval', 'db.adminCommand("ping")'],
    redis: ['redis-cli', 'ping'],
  }
  const cmd = cmds[serviceId]
  if (!cmd) return
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 2000))
    try {
      const exec = await docker.getContainer(containerName).exec({ Cmd: cmd, AttachStdout: true, AttachStderr: true })
      const stream = await exec.start({ hijack: true, stdin: false } as any)
      const code = await new Promise<number>(resolve => {
        stream.resume()
        stream.on('end', async () => {
          try { const info = await exec.inspect(); resolve(info.ExitCode ?? 1) } catch { resolve(1) }
        })
      })
      if (code === 0) return
    } catch { /* not ready yet */ }
  }
}

// Topological sort — returns sorted IDs or throws on cycle
function topoSort(services: Array<{ id: string; dependsOn: string[] }>): string[] {
  const result: string[] = []
  const visited = new Set<string>()
  const visiting = new Set<string>()
  const map = new Map(services.map(s => [s.id, s]))

  function visit(id: string) {
    if (visited.has(id)) return
    if (visiting.has(id)) throw new Error(`Dépendance circulaire détectée autour du service "${id}"`)
    visiting.add(id)
    const svc = map.get(id)
    if (svc) for (const dep of svc.dependsOn) visit(dep)
    visiting.delete(id)
    visited.add(id)
    result.push(id)
  }

  for (const svc of services) visit(svc.id)
  return result
}

// Build a Docker image from an artifact file in memory, return image tag
async function buildArtifactImage(
  imageName: string,
  artifactBuffer: Buffer,
  fileName: string,
  javaVersion: string,
): Promise<void> {
  const buildId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const tmpDir = path.join(os.tmpdir(), `repo2run-compose-${buildId}`)
  fs.mkdirSync(tmpDir, { recursive: true })

  try {
    const ext = fileName.toLowerCase().split('.').pop()
    let dockerfileLines: string[]

    if (ext === 'jar') {
      fs.writeFileSync(path.join(tmpDir, 'app.jar'), artifactBuffer)
      dockerfileLines = [
        `FROM eclipse-temurin:${javaVersion}-jre-alpine`,
        'COPY app.jar /app.jar',
        'ENV JAVA_OPTS=""',
        'EXPOSE 8080',
        'ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app.jar"]',
      ]
    } else if (ext === 'py') {
      fs.writeFileSync(path.join(tmpDir, 'app.py'), artifactBuffer)
      dockerfileLines = [
        'FROM python:3.12-alpine',
        'WORKDIR /app',
        'COPY app.py /app/app.py',
        'EXPOSE 8000',
        'CMD ["python", "/app/app.py"]',
      ]
    } else if (ext === 'zip') {
      // Zip Python project → extract to /app, install requirements if present
      fs.writeFileSync(path.join(tmpDir, 'app.zip'), artifactBuffer)
      dockerfileLines = [
        'FROM python:3.12-alpine',
        'RUN apk add --no-cache unzip',
        'WORKDIR /app',
        'COPY app.zip /app.zip',
        'RUN unzip /app.zip -d /app && rm /app.zip',
        'RUN if [ -f /app/requirements.txt ]; then pip install --no-cache-dir -r /app/requirements.txt; fi',
        'EXPOSE 8000',
        'CMD ["sh", "-c", "python main.py 2>/dev/null || python app.py 2>/dev/null || echo Container running"]',
      ]
    } else {
      throw new Error(`Type de fichier non supporté: .${ext}`)
    }

    fs.writeFileSync(path.join(tmpDir, 'Dockerfile'), dockerfileLines.join('\n'))

    const buildStream = await new Promise<NodeJS.ReadableStream>((resolve, reject) => {
      docker.buildImage(
        { context: tmpDir, src: ['Dockerfile', ext === 'jar' ? 'app.jar' : ext === 'py' ? 'app.py' : 'app.zip'] },
        { t: imageName },
        (err: any, stream: any) => { if (err) return reject(err); resolve(stream) },
      )
    })

    await new Promise<void>((resolve, reject) => {
      docker.modem.followProgress(buildStream, (err: any, output: any[]) => {
        if (err) return reject(err)
        const errMsg = output?.find((o: any) => o?.error)?.error
        if (errMsg) return reject(new Error(errMsg))
        resolve()
      })
    })
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

// Recursively list all file paths relative to a base directory
function getAllFilesRelative(dir: string, base = dir): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...getAllFilesRelative(full, base))
    } else {
      results.push(path.relative(base, full).replace(/\\/g, '/'))
    }
  }
  return results
}

// Clone a git repo and build a Docker image from it
async function buildFromGit(
  imageName: string,
  repoUrl: string,
  branch: string,
  pat?: string,
): Promise<void> {
  const buildId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const tmpDir = path.join(os.tmpdir(), `repo2run-git-${buildId}`)
  fs.mkdirSync(tmpDir, { recursive: true })

  try {
    // Build authenticated URL if PAT provided
    let cloneUrl = repoUrl.trim()
    if (pat) {
      const urlObj = new URL(cloneUrl)
      urlObj.username = 'oauth2'
      urlObj.password = pat
      cloneUrl = urlObj.toString()
    }

    // Clone (depth 1 for speed, timeout 120s)
    execSync(
      `git clone --depth 1 --branch "${branch}" "${cloneUrl}" "${tmpDir}"`,
      { stdio: 'pipe', timeout: 120_000 },
    )

    // Remove .git to reduce context size
    fs.rmSync(path.join(tmpDir, '.git'), { recursive: true, force: true })

    let buildContextDir = tmpDir
    let dockerfilePath = path.join(buildContextDir, 'Dockerfile')
    let dockerfileRel = 'Dockerfile'

    // If no Dockerfile at root, try using the first buildable service from root compose.
    if (!fs.existsSync(dockerfilePath)) {
      const composeFile = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml']
        .find(name => fs.existsSync(path.join(tmpDir, name)))

      if (composeFile) {
        try {
          const doc = yaml.load(fs.readFileSync(path.join(tmpDir, composeFile), 'utf8')) as
            { services?: Record<string, { build?: string | { context?: string; dockerfile?: string } }> } | undefined
          const services = doc?.services ?? {}

          let selectedBuild: string | { context?: string; dockerfile?: string } | undefined
          for (const service of Object.values(services)) {
            if (service?.build) {
              selectedBuild = service.build
              break
            }
          }

          if (selectedBuild) {
            const contextRel = typeof selectedBuild === 'string'
              ? selectedBuild
              : (selectedBuild.context ?? '.')
            const candidateContext = path.resolve(tmpDir, contextRel)

            if (candidateContext.startsWith(tmpDir) && fs.existsSync(candidateContext)) {
              buildContextDir = candidateContext
              dockerfileRel = typeof selectedBuild === 'string'
                ? 'Dockerfile'
                : (selectedBuild.dockerfile ?? 'Dockerfile')
              dockerfilePath = path.resolve(buildContextDir, dockerfileRel)
            }
          }
        } catch {
          // Ignore compose parsing errors and continue with auto-detection below.
        }
      }
    }

    // Auto-generate Dockerfile if missing
    if (!fs.existsSync(dockerfilePath)) {
      let generatedLines: string[]
      if (fs.existsSync(path.join(buildContextDir, 'build.gradle.kts')) || fs.existsSync(path.join(buildContextDir, 'build.gradle'))) {
        // Java / Gradle — two-stage build with gradlew
        generatedLines = [
          'FROM eclipse-temurin:21-jdk-alpine AS build',
          'WORKDIR /app',
          'COPY . .',
          'RUN chmod +x gradlew && ./gradlew build -x test --no-daemon',
          'FROM eclipse-temurin:21-jre-alpine',
          'WORKDIR /app',
          'COPY --from=build /app/build/libs/ /app/libs/',
          'EXPOSE 8080',
          'ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/libs/*.jar"]',
        ]
      } else if (fs.existsSync(path.join(buildContextDir, 'pom.xml'))) {
        // Java / Maven — two-stage build
        generatedLines = [
          'FROM maven:3.9-eclipse-temurin-21-alpine AS build',
          'WORKDIR /app',
          'COPY . .',
          'RUN mvn package -DskipTests -q',
          'FROM eclipse-temurin:21-jre-alpine',
          'WORKDIR /app',
          'COPY --from=build /app/target/ /app/target/',
          'EXPOSE 8080',
          'ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/target/*.jar"]',
        ]
      } else if (fs.existsSync(path.join(buildContextDir, 'requirements.txt'))) {
        // Python
        generatedLines = [
          'FROM python:3.12-alpine',
          'WORKDIR /app',
          'COPY requirements.txt .',
          'RUN pip install --no-cache-dir -r requirements.txt',
          'COPY . .',
          'EXPOSE 8000',
          'CMD ["sh", "-c", "python main.py 2>/dev/null || python app.py 2>/dev/null || echo Container running"]',
        ]
      } else if (fs.existsSync(path.join(buildContextDir, 'package.json'))) {
        const pkgRaw = fs.readFileSync(path.join(buildContextDir, 'package.json'), 'utf8')
        const pkg = JSON.parse(pkgRaw)
        const hasBuildScript = !!(pkg.scripts?.build)
        const isViteOrSpa =
          fs.existsSync(path.join(buildContextDir, 'vite.config.js')) ||
          fs.existsSync(path.join(buildContextDir, 'vite.config.ts')) ||
          fs.existsSync(path.join(buildContextDir, 'angular.json')) ||
          hasBuildScript

        if (isViteOrSpa) {
          // SPA Vite/React/Vue — multi-stage build puis nginx
          const outDir = pkg.build?.outDir ?? 'dist'
          // Always use npm in Docker (matches GitHub Actions workflow), ignore bun lockfile
          const installCmd = 'RUN node --max-old-space-size=384 /usr/local/bin/npm install'

          // Detect GitHub Pages base path (e.g. base: '/repo-name/')
          let viteBase = '/'
          const viteConfigFile = ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs']
            .find(f => fs.existsSync(path.join(buildContextDir, f)))
          if (viteConfigFile) {
            try {
              const viteContent = fs.readFileSync(path.join(buildContextDir, viteConfigFile), 'utf8')
              // Match static: base: '/repo-name/'
              const staticMatch = viteContent.match(/\bbase\s*:\s*['"`]([^'"`/][^'"`]*)['"`]/)
              // Match conditional: base: ... ? '/repo-name/' : '/'
              const conditionalMatch = viteContent.match(/\bbase\s*:.*\?\s*['"`](\/[^'"`]+\/)['"`]/)
              if (staticMatch) viteBase = staticMatch[1]
              else if (conditionalMatch) viteBase = conditionalMatch[1]
            } catch { /* ignore */ }
          }
          if (!viteBase.endsWith('/')) viteBase += '/'

          // Patch base directly in the source file before build — most reliable approach
          // Handles both static base: '/path/' AND conditional base: env === 'production' ? '/path/' : '/'
          const patchViteConfig = viteBase !== '/' && viteConfigFile
            ? `RUN sed -i "s|base:.*|base: '/',|g" ${viteConfigFile}`
            : null
          const buildCmd = 'RUN node --max-old-space-size=384 /usr/local/bin/npm run build'

          const nginxConf = [
            'server {',
            '  listen 80;',
            '  root /usr/share/nginx/html;',
            '  index index.html;',
            '  location / {',
            '    try_files $uri $uri/ /index.html;',
            '  }',
            '}',
          ].join('\\n')

          generatedLines = [
            'FROM node:20-alpine AS build',
            'WORKDIR /app',
            'COPY package*.json ./',
            installCmd,
            'COPY . .',
            ...(patchViteConfig ? [patchViteConfig] : []),
            buildCmd,
            'FROM nginx:alpine',
            `COPY --from=build /app/${outDir}/ /usr/share/nginx/html/`,
            `RUN printf '${nginxConf}' > /etc/nginx/conf.d/default.conf`,
            'EXPOSE 80',
            'CMD ["nginx", "-g", "daemon off;"]',
          ]
        } else {
          // Serveur Node.js classique
          generatedLines = [
            'FROM node:20-alpine',
            'WORKDIR /app',
            'COPY package*.json ./',
            'RUN npm install --omit=dev',
            'COPY . .',
            'EXPOSE 3000',
            'CMD ["sh", "-c", "node index.js 2>/dev/null || npm start 2>/dev/null || echo Container running"]',
          ]
        }
      } else if (
        fs.existsSync(path.join(buildContextDir, 'index.html')) ||
        fs.readdirSync(buildContextDir).some(f => f.endsWith('.html'))
      ) {
        // Site statique HTML pur — nginx direct
        generatedLines = [
          'FROM nginx:alpine',
          'COPY . /usr/share/nginx/html',
          'EXPOSE 80',
          'CMD ["nginx", "-g", "daemon off;"]',
        ]
      } else {
        throw new Error(
          `Impossible de détecter le type de projet dans "${repoUrl}". ` +
          'Ajoutez un Dockerfile, ou un fichier index.html / package.json / requirements.txt / pom.xml / build.gradle.',
        )
      }
      const dockerfileDir = path.dirname(dockerfilePath)
      fs.mkdirSync(dockerfileDir, { recursive: true })
      fs.writeFileSync(dockerfilePath, generatedLines.join('\n'))
    }

    // Build Docker image from the selected context directory.
    const allFiles = getAllFilesRelative(buildContextDir)
    if (!allFiles.includes(dockerfileRel)) allFiles.push(dockerfileRel)
    const buildStream = await new Promise<NodeJS.ReadableStream>((resolve, reject) => {
      docker.buildImage(
        { context: buildContextDir, src: allFiles },
        { t: imageName, dockerfile: dockerfileRel },
        (err: any, stream: any) => { if (err) return reject(err); resolve(stream) },
      )
    })

    await new Promise<void>((resolve, reject) => {
      docker.modem.followProgress(buildStream, (err: any, output: any[]) => {
        if (err) return reject(err)
        const errMsg = output?.find((o: any) => o?.error)?.error
        if (errMsg) return reject(new Error(errMsg))
        resolve()
      })
    })
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

// Stop and remove all containers belonging to a project (used on failed deploy)
async function cleanupProjectContainers(projectName: string): Promise<void> {
  try {
    const containers = await docker.listContainers({ all: true, filters: JSON.stringify({ label: [`com.docker.compose.project=${projectName}`] }) })
    await Promise.allSettled(
      containers.map(async info => {
        try {
          const c = docker.getContainer(info.Id)
          await c.remove({ force: true })
        } catch { /* ignore individual errors */ }
      }),
    )
  } catch { /* ignore */ }
}

// ─── GET /api/compose/state/:projectName ─────────────────────────────────────
router.get('/state/:projectName', adminOnly, (req: any, res: any) => {
  const { projectName } = req.params
  const row = getDb()
    .prepare('SELECT state_json FROM canvas_stacks WHERE project_name = ?')
    .get(projectName) as { state_json: string } | undefined
  if (!row) return res.status(404).json({ error: 'No canvas state found' })
  res.json(JSON.parse(row.state_json))
})

// ─── GET /api/compose/project-source/:projectName ────────────────────────────
// Reads the original docker-compose.yml from the host and returns per-service
// build/image info so the canvas can reconstruct the full definition.
router.get('/project-source/:projectName', adminOnly, async (req: any, res: any) => {
  const { projectName } = req.params
  try {
    // Find one container for this project to get the compose file path label
    const containers = await docker.listContainers({
      all: true,
      filters: JSON.stringify({ label: [`com.docker.compose.project=${projectName}`] }),
    })
    if (containers.length === 0) return res.status(404).json({ error: 'No containers found' })

    const labels = containers[0].Labels ?? {}
    const configFiles: string = labels['com.docker.compose.project.config_files'] ?? ''
    const workingDir: string = labels['com.docker.compose.project.working_dir'] ?? ''

    // Convert host Windows path → Linux container path (Docker Desktop WSL mount)
    const toLinux = (p: string) =>
      p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/run/desktop/mnt/host/${d.toLowerCase()}`)

    const configPath = toLinux(configFiles.split(',')[0].trim())

    if (!configPath || !fs.existsSync(configPath)) {
      return res.status(404).json({ error: 'Compose file not found on host' })
    }

    const raw = fs.readFileSync(configPath, 'utf8')
    const doc = yaml.load(raw) as any
    const services: Record<string, any> = doc?.services ?? {}
    const linuxWorkingDir = toLinux(workingDir)

    const result: Record<string, {
      build?: string
      image?: string
      env?: Record<string, string>
      ports?: string[]
      volumes?: string[]
      networks?: string[]
      restartPolicy?: string
    }> = {}

    for (const [svcName, svc] of Object.entries(services)) {
      const s = svc as any
      const entry: typeof result[string] = {}
      if (s.build) {
        const buildCtx = typeof s.build === 'string' ? s.build : s.build.context ?? '.'
        // Resolve relative build paths against working dir
        entry.build = buildCtx.startsWith('.') ? path.posix.join(linuxWorkingDir, buildCtx) : buildCtx
      }
      if (s.image) entry.image = s.image
      if (s.environment) {
        if (Array.isArray(s.environment)) {
          entry.env = Object.fromEntries(s.environment.map((e: string) => {
            const i = e.indexOf('='); return i === -1 ? [e, ''] : [e.slice(0, i), e.slice(i + 1)]
          }))
        } else {
          entry.env = Object.fromEntries(
            Object.entries(s.environment).map(([k, v]) => [k, String(v ?? '')])
          )
        }
      }
      if (s.ports) entry.ports = s.ports.map((p: any) => String(p))
      if (s.volumes) entry.volumes = s.volumes.map((v: any) => (typeof v === 'string' ? v : `${v.source}:${v.target}`))
      if (s.networks) entry.networks = Array.isArray(s.networks) ? s.networks : Object.keys(s.networks)
      if (s.restart) entry.restartPolicy = s.restart
      result[svcName] = entry
    }

    res.json(result)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ─── POST /api/compose/deploy ─────────────────────────────────────────────────
router.post('/deploy', adminOnly, upload.any(), async (req: any, res: any) => {
  let config: {
    projectName: string
    networkDefs?: Array<{ name: string; driver?: string; external?: boolean }>
    githubSources?: Array<{ serviceId: string; repoUrl: string; branch: string; pat?: string }>
    canvasState?: object   // Serialized canvas (blocks, edges, positions, cfBlocks, etc.)
    services: Array<{
      id: string
      catalogId?: string
      name: string
      image: string
      ports: Array<{ host: number; container: number; protocol?: string }>
      envVars: Array<{ key: string; value: string }>
      volumes: Array<{ host: string; container: string }>
      dependsOn: string[]
      networks?: string[]   // names of custom networks
      restartPolicy: string
      buildContext?: boolean
      javaVersion?: string
      artifactFileName?: string
      command?: string[]    // Optional CMD override (e.g. tunnel run for cloudflared)
    }>
  }

  try {
    config = JSON.parse(req.body?.config ?? '{}')
  } catch {
    return res.status(400).json({ error: 'Config JSON invalide' })
  }

  const { projectName, services } = config
  if (!projectName?.trim()) return res.status(400).json({ error: 'projectName requis' })
  if (!Array.isArray(services) || services.length === 0) return res.status(400).json({ error: 'Services requis' })

  const safeProject = projectName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-')
  const networkName = `${safeProject}-net`
  const isSelfDeploy = safeProject === SELF_PROJECT

  // On redeploy, tear down existing containers for this project before creating new ones.
  // Skip for self-deploy — we send response first and apply containers in background instead.
  if (!isSelfDeploy) {
    await cleanupProjectContainers(safeProject)
  }

  // Map uploaded files by field name: "artifact-{serviceId}"
  const fileMap = new Map<string, Express.Multer.File>()
  if (Array.isArray(req.files)) {
    for (const f of req.files) fileMap.set(f.fieldname, f)
  }

  // Topological sort
  let sortedIds: string[]
  try {
    sortedIds = topoSort(services.map(s => ({ id: s.id, dependsOn: s.dependsOn ?? [] })))
  } catch (err: any) {
    return res.status(400).json({ error: err.message })
  }

  const sortedServices = sortedIds.map(id => services.find(s => s.id === id)!)

  try {
    await ensureNetwork(networkName)

    // Create custom networks (skip external ones)
    for (const netDef of config.networkDefs ?? []) {
      if (!netDef.external) {
        await ensureNetwork(netDef.name, netDef.driver ?? 'bridge')
      }
    }

    const idToSafeName = new Map<string, string>()
    for (const svc of services) {
      idToSafeName.set(svc.id, svc.name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'))
    }

    // Build images from git sources before starting containers
    const gitSourceMap = new Map<string, { repoUrl: string; branch: string; pat?: string }>()
    for (const gs of config.githubSources ?? []) {
      if (gs.repoUrl?.trim()) gitSourceMap.set(gs.serviceId, gs)
    }
    for (const svc of services) {
      const gs = gitSourceMap.get(svc.id)
      if (gs) {
        const safeName = idToSafeName.get(svc.id)!
        const imageTag = `${safeProject}-${safeName}:latest`
        try {
          await buildFromGit(imageTag, gs.repoUrl, gs.branch, gs.pat)
        } catch (buildErr: any) {
          // Clean up any containers already started for this project (only if not self-deploy)
          if (!isSelfDeploy) await cleanupProjectContainers(safeProject)
          throw buildErr
        }
        svc.image = imageTag
      }
    }

    const created: string[] = []
    // Collect container specs (image + config) — actual creation happens below
    type ContainerSpec = { safeName: string; createOpts: any; catalogId: string }
    const containerSpecs: ContainerSpec[] = []

    for (const svc of sortedServices) {
      const safeName = idToSafeName.get(svc.id)!
      let imageRef = (svc.image || 'alpine').trim()

      // Build from artifact if needed
      if (svc.buildContext) {
        const artifactFile = fileMap.get(`artifact-${svc.id}`)
        if (!artifactFile) return res.status(400).json({ error: `Artefact manquant pour le service "${svc.name}"` })
        imageRef = `${safeProject}-${safeName}:latest`
        await buildArtifactImage(
          imageRef,
          artifactFile.buffer,
          svc.artifactFileName ?? artifactFile.originalname,
          svc.javaVersion ?? '21',
        )
      } else {
        await pullIfMissing(imageRef)
      }

      const ExposedPorts: Record<string, Record<never, never>> = {}
      const PortBindings: Record<string, { HostPort: string }[]> = {}
      for (const p of svc.ports ?? []) {
        const key = `${p.container}/${p.protocol ?? 'tcp'}`
        ExposedPorts[key] = {}
        PortBindings[key] = [{ HostPort: String(p.host) }]
      }

      // ── DNS injection: auto-add HOST/PORT env vars for each dependency ──────
      const defaultDepPorts: Record<string, number> = { postgres: 5432, mysql: 3306, mongodb: 27017, redis: 6379 }
      // Some services use non-standard env var names for their DB host
      const DB_ENV_OVERRIDES: Record<string, Record<string, { host: string; port?: string }>> = {
        wordpress: { mysql: { host: 'WORDPRESS_DB_HOST' }, postgres: { host: 'WORDPRESS_DB_HOST' } },
        grafana: { postgres: { host: 'GF_DATABASE_HOST' } },
      }
      const svcCatalogId = svc.catalogId ?? svc.id.split('-')[0]
      const injectedEnv = new Map<string, string>()
      for (const depId of svc.dependsOn ?? []) {
        const depSvc = services.find(s => s.id === depId)
        if (!depSvc) continue
        const depCatalogId = depSvc.catalogId ?? depSvc.id
        const depSafeName = idToSafeName.get(depId)
        if (!depSafeName) continue
        const override = DB_ENV_OVERRIDES[svcCatalogId]?.[depCatalogId]
        if (override) {
          injectedEnv.set(override.host, depSafeName)
          if (override.port) {
            const defaultPort = defaultDepPorts[depCatalogId]
            if (defaultPort) injectedEnv.set(override.port, String(defaultPort))
          }
        } else {
          const prefix = depCatalogId.toUpperCase().replace(/-/g, '_')
          injectedEnv.set(`${prefix}_HOST`, depSafeName)
          const defaultPort = defaultDepPorts[depCatalogId]
          if (defaultPort) injectedEnv.set(`${prefix}_PORT`, String(defaultPort))
        }
      }

      // User-defined env vars override injected ones
      const userEnvKeys = new Set((svc.envVars ?? []).filter(e => e.key).map(e => e.key))
      const extraEnv = [...injectedEnv.entries()]
        .filter(([k]) => !userEnvKeys.has(k))
        .map(([k, v]) => `${k}=${v}`)

      let Env = [
        ...extraEnv,
        ...(svc.envVars ?? [])
          .filter(e => e.key && e.value !== undefined && e.value !== '')
          .map(e => `${e.key}=${e.value}`),
      ]

      // Safety net: for Grafana + Postgres, always bind DB host to the real dependency DNS name.
      // This prevents stale preset values like GF_DATABASE_HOST=postgres:5432 when service was renamed.
      if (svcCatalogId === 'grafana') {
        const postgresDepId = (svc.dependsOn ?? []).find(depId => {
          const depSvc = services.find(s => s.id === depId)
          if (!depSvc) return false
          const depCatalogId = depSvc.catalogId ?? depSvc.id
          return depCatalogId === 'postgres'
        })
        const postgresHost = postgresDepId ? idToSafeName.get(postgresDepId) : null
        if (postgresHost) {
          Env = Env.filter(e => !e.startsWith('GF_DATABASE_TYPE=') && !e.startsWith('GF_DATABASE_HOST='))
          Env.push('GF_DATABASE_TYPE=postgres')
          Env.push(`GF_DATABASE_HOST=${postgresHost}:5432`)
        }
      }

      const Binds = (svc.volumes ?? [])
        .filter(v => v.host && v.container)
        .map(v => `${v.host}:${v.container}`)

      // Use catalogId sent from frontend (reliable), fallback to id prefix
      const catalogId = svc.catalogId ?? svc.id.split('-')[0]

      containerSpecs.push({
        safeName,
        catalogId,
        createOpts: {
          name: safeName,
          Image: imageRef,
          ...(svc.command && svc.command.length > 0 ? { Cmd: svc.command } : {}),
          ExposedPorts,
          Env,
          Labels: {
            'com.docker.compose.project': safeProject,
            'com.docker.compose.service': safeName,
            'com.docker.compose.depends_on': JSON.stringify(
              (svc.dependsOn ?? []).map(depId => idToSafeName.get(depId)).filter(Boolean)
            ),
          },
          HostConfig: {
            PortBindings,
            Binds,
            RestartPolicy: { Name: (svc.restartPolicy as any) ?? 'unless-stopped' },
          },
          NetworkingConfig: {
            EndpointsConfig: {
              [networkName]: {},
              ...(Object.fromEntries((svc.networks ?? []).map(netName => [netName, {}])))
            }
          },
        } as any,
      })
    }

    // Helper: create and start all collected container specs
    const runSpecs = async () => {
      await cleanupProjectContainers(safeProject)
      for (const spec of containerSpecs) {
        const container = await docker.createContainer(spec.createOpts)
        try {
          await container.start()
        } catch (startErr: any) {
          try { await container.remove({ force: true }) } catch { /* ignore */ }
          throw startErr
        }
        await waitForServiceReady(spec.safeName, spec.catalogId)
        created.push(spec.safeName)
      }
    }

    const saveCanvasState = () => {
      if (!config.canvasState) return
      try {
        getDb().prepare(`
          INSERT INTO canvas_stacks (project_name, state_json, updated_at)
          VALUES (?, ?, datetime('now'))
          ON CONFLICT(project_name) DO UPDATE SET
            state_json = excluded.state_json,
            updated_at = excluded.updated_at
        `).run(safeProject, JSON.stringify(config.canvasState))
      } catch { /* non-blocking */ }
    }

    if (isSelfDeploy) {
      // For self-redeployment: respond first so the client navigates away,
      // then replace containers in the background (backend will restart itself)
      saveCanvasState()
      res.status(201).json({ created: containerSpecs.map(s => s.safeName), errors: [] })
      setImmediate(() => runSpecs().catch(err => console.error('[self-deploy error]', err.message)))
    } else {
      await runSpecs()
      res.status(201).json({ created, errors: [] })
      saveCanvasState()
    }
  } catch (err: any) {
    // Clean up all containers started during this failed deploy
    await cleanupProjectContainers(safeProject)
    res.status(500).json({ error: err.message })
  }
})

export default router

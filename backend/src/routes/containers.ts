import { Router } from 'express'
import path from 'path'
import fs from 'fs'
import os from 'os'
import docker, { demuxDockerLogs } from '../services/docker'
import { adminOnly } from '../middleware/auth'
import { templates } from '../templates'

const router = Router()

// eslint-disable-next-line @typescript-eslint/no-require-imports
const multer = require('multer')
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req: any, file: any, cb: any) => {
    if (!file.originalname.toLowerCase().endsWith('.jar')) return cb(new Error('Seuls les fichiers .jar sont acceptés'))
    cb(null, true)
  },
})

// ─── Linked service definitions ─────────────────────────────────────────────────
const LINKED_SERVICE_DEFS: Record<string, {
  image: string
  getEnv: (vars: Record<string, string>) => string[]
  injectIntoMain: (serviceName: string, vars: Record<string, string>) => Record<string, string>
}> = {
  postgres: {
    image: 'postgres:17-alpine',
    getEnv: (v) => [
      `POSTGRES_PASSWORD=${v.POSTGRES_PASSWORD ?? ''}`,
      `POSTGRES_DB=${v.POSTGRES_DB || 'appdb'}`,
      `POSTGRES_USER=${v.POSTGRES_USER || 'app'}`,
    ],
    injectIntoMain: (name, v) => ({
      SPRING_DATASOURCE_URL: `jdbc:postgresql://${name}:5432/${v.POSTGRES_DB || 'appdb'}`,
      SPRING_DATASOURCE_USERNAME: v.POSTGRES_USER || 'app',
      SPRING_DATASOURCE_PASSWORD: v.POSTGRES_PASSWORD ?? '',
      DATABASE_URL: `postgresql://${v.POSTGRES_USER || 'app'}:${v.POSTGRES_PASSWORD ?? ''}@${name}:5432/${v.POSTGRES_DB || 'appdb'}`,
      DB_HOST: name, DB_PORT: '5432', DB_NAME: v.POSTGRES_DB || 'appdb',
      DB_USER: v.POSTGRES_USER || 'app', DB_PASSWORD: v.POSTGRES_PASSWORD ?? '',
    }),
  },
  mysql: {
    image: 'mysql:8',
    getEnv: (v) => [
      `MYSQL_ROOT_PASSWORD=${v.MYSQL_ROOT_PASSWORD ?? ''}`,
      `MYSQL_DATABASE=${v.MYSQL_DATABASE || 'appdb'}`,
      `MYSQL_USER=${v.MYSQL_USER || 'app'}`,
      `MYSQL_PASSWORD=${v.MYSQL_PASSWORD || v.MYSQL_ROOT_PASSWORD || ''}`,
    ],
    injectIntoMain: (name, v) => ({
      SPRING_DATASOURCE_URL: `jdbc:mysql://${name}:3306/${v.MYSQL_DATABASE || 'appdb'}`,
      SPRING_DATASOURCE_USERNAME: v.MYSQL_USER || 'app',
      SPRING_DATASOURCE_PASSWORD: v.MYSQL_PASSWORD || v.MYSQL_ROOT_PASSWORD || '',
      DATABASE_URL: `mysql://${v.MYSQL_USER || 'app'}:${v.MYSQL_PASSWORD || v.MYSQL_ROOT_PASSWORD || ''}@${name}:3306/${v.MYSQL_DATABASE || 'appdb'}`,
      DB_HOST: name, DB_PORT: '3306', DB_NAME: v.MYSQL_DATABASE || 'appdb',
      DB_USER: v.MYSQL_USER || 'app', DB_PASSWORD: v.MYSQL_PASSWORD || v.MYSQL_ROOT_PASSWORD || '',
    }),
  },
  mongodb: {
    image: 'mongo:7',
    getEnv: (v) => [
      `MONGO_INITDB_ROOT_USERNAME=${v.MONGO_INITDB_ROOT_USERNAME || 'admin'}`,
      `MONGO_INITDB_ROOT_PASSWORD=${v.MONGO_INITDB_ROOT_PASSWORD ?? ''}`,
      `MONGO_INITDB_DATABASE=${v.MONGO_INITDB_DATABASE || 'appdb'}`,
    ],
    injectIntoMain: (name, v) => ({
      SPRING_DATA_MONGODB_URI: `mongodb://${v.MONGO_INITDB_ROOT_USERNAME || 'admin'}:${v.MONGO_INITDB_ROOT_PASSWORD ?? ''}@${name}:27017/${v.MONGO_INITDB_DATABASE || 'appdb'}?authSource=admin`,
      MONGODB_URI: `mongodb://${v.MONGO_INITDB_ROOT_USERNAME || 'admin'}:${v.MONGO_INITDB_ROOT_PASSWORD ?? ''}@${name}:27017/${v.MONGO_INITDB_DATABASE || 'appdb'}?authSource=admin`,
      DB_HOST: name,
    }),
  },
  redis: {
    image: 'redis:7-alpine',
    getEnv: (_v) => [],
    injectIntoMain: (name, _v) => ({
      SPRING_DATA_REDIS_HOST: name,
      SPRING_REDIS_HOST: name,
      REDIS_HOST: name,
      REDIS_URL: `redis://${name}:6379`,
    }),
  },
}

// ─── Shared helpers ───────────────────────────────────────────────────────────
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

interface LinkedSvc { serviceId: string; vars: Record<string, string> }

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

async function deployLinkedServices(
  services: LinkedSvc[],
  mainName: string,
  networkName: string,
  projectLabel: string,
): Promise<Record<string, string>> {
  const injected: Record<string, string> = {}
  for (const svc of services) {
    const def = LINKED_SERVICE_DEFS[svc.serviceId]
    if (!def) continue
    const svcName = `${mainName}-${svc.serviceId}`
    await pullIfMissing(def.image)
    const c = await docker.createContainer({
      name: svcName,
      Image: def.image,
      Env: def.getEnv(svc.vars),
      Labels: { 'com.docker.compose.project': projectLabel, 'com.docker.compose.service': svc.serviceId },
      HostConfig: { RestartPolicy: { Name: 'unless-stopped' }, Binds: [] },
      NetworkingConfig: { EndpointsConfig: { [networkName]: {} } },
    } as any)
    await c.start()
    await waitForServiceReady(svcName, svc.serviceId)
    Object.assign(injected, def.injectIntoMain(svcName, svc.vars))
  }
  return injected
}

async function ensureNetwork(name: string) {
  try { await docker.createNetwork({ Name: name, Driver: 'bridge' }) } catch { /* already exists */ }
}

// GET /api/containers/templates — list predefined templates (before /:id to avoid conflict)
router.get('/templates', (_req, res) => {
  res.json(templates)
})

// GET /api/containers — list all containers
router.get('/', async (_req, res) => {
  try {
    const containers = await docker.listContainers({ all: true })
    res.json(containers)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/containers/:id — inspect one container
router.get('/:id', async (req, res) => {
  try {
    const info = await docker.getContainer(req.params.id).inspect()
    res.json(info)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/containers/:id/logs
router.get('/:id/logs', async (req, res) => {
  try {
    const tail = req.query.tail ? Number(req.query.tail) : 200
    const logBuffer = (await docker.getContainer(req.params.id).logs({
      stdout: true,
      stderr: true,
      tail,
      timestamps: true,
      follow: false,
    })) as unknown as Buffer

    const lines = demuxDockerLogs(logBuffer)
    res.json({ logs: lines })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/containers/with-services — create linked services + main container on shared network
router.post('/with-services', adminOnly, async (req, res) => {
  const { main, services = [] }: { main: any; services: LinkedSvc[] } = req.body ?? {}
  if (!main?.image?.trim()) return res.status(400).json({ error: 'Image requise' })

  const safeName = (main.name || 'app').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-')
  const networkName = `${safeName}-net`

  try {
    await ensureNetwork(networkName)

    // Deploy linked services + collect injected env vars
    const injectedEnv = await deployLinkedServices(services, safeName, networkName, safeName)

    // Merge injected env into main env (injected values don't overwrite explicit user values)
    const userEnvKeys = new Set((main.envVars ?? []).map((e: any) => e.key))
    const extraEnvVars = Object.entries(injectedEnv)
      .filter(([k]) => !userEnvKeys.has(k))
      .map(([k, v]) => ({ key: k, value: v }))

    const mergedPayload = { ...main, name: safeName, network: networkName, envVars: [...(main.envVars ?? []), ...extraEnvVars] }

    // Pull + create main container
    const imageRef = mergedPayload.image.trim()
    await pullIfMissing(imageRef)

    const ExposedPorts: Record<string, Record<never, never>> = {}
    const PortBindings: Record<string, { HostPort: string }[]> = {}
    if (Array.isArray(mergedPayload.ports)) {
      for (const p of mergedPayload.ports) {
        const key = `${p.container}/${p.protocol ?? 'tcp'}`
        ExposedPorts[key] = {}; PortBindings[key] = [{ HostPort: String(p.host) }]
      }
    }
    const Env: string[] = mergedPayload.envVars
      .filter((e: any) => e.key && e.value !== undefined && e.value !== '')
      .map((e: any) => `${e.key}=${e.value}`)
    const Binds: string[] = Array.isArray(mergedPayload.volumes)
      ? mergedPayload.volumes.filter((v: any) => v.host && v.container).map((v: any) => `${v.host}:${v.container}`)
      : []

    const container = await docker.createContainer({
      name: safeName,
      Image: imageRef,
      Cmd: Array.isArray(mergedPayload.cmd) && mergedPayload.cmd.length > 0 ? mergedPayload.cmd : undefined,
      ExposedPorts, Env,
      Labels: { 'com.docker.compose.project': safeName },
      HostConfig: { PortBindings, Binds, RestartPolicy: { Name: mergedPayload.restartPolicy ?? 'unless-stopped' } },
      NetworkingConfig: { EndpointsConfig: { [networkName]: {} } },
    } as any)
    await container.start()
    res.status(201).json(await container.inspect())
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/containers/from-jar — build Docker image from uploaded .jar then create + start container
router.post('/from-jar', adminOnly, upload.single('file'), async (req: any, res: any) => {
  if (!req.file) return res.status(400).json({ error: 'Fichier .jar requis' })

  let config: any
  try { config = JSON.parse(req.body.config ?? '{}') } catch {
    return res.status(400).json({ error: 'Config JSON invalide' })
  }

  const { name, ports, envVars, volumes, restartPolicy, network, javaVersion = '21', linkedServices = [] } = config

  if (!/^\d{2,3}$/.test(String(javaVersion))) {
    return res.status(400).json({ error: 'Version Java invalide' })
  }

  const safeName = (name || 'spring-app').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-')
  const imageName = `${safeName}:latest`
  const networkName = linkedServices.length > 0 ? `${safeName}-net` : (network?.trim() || undefined)

  // Write build context to container's /tmp, build via Docker socket API
  const buildId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const tmpDir = path.join(os.tmpdir(), `repo2run-jar-${buildId}`)
  fs.mkdirSync(tmpDir, { recursive: true })
  fs.writeFileSync(path.join(tmpDir, 'app.jar'), req.file.buffer)
  fs.writeFileSync(path.join(tmpDir, 'Dockerfile'), [
    `FROM eclipse-temurin:${javaVersion}-jre-alpine`,
    'COPY app.jar /app.jar',
    'ENV JAVA_OPTS=""',
    'EXPOSE 8080',
    'ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app.jar"]',
  ].join('\n'))

  try {
    const buildStream = await new Promise<NodeJS.ReadableStream>((resolve, reject) => {
      docker.buildImage(
        { context: tmpDir, src: ['Dockerfile', 'app.jar'] },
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
  } catch (err: any) {
    return res.status(500).json({ error: `Build échoué: ${err.message}` })
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }

  // Create + start container
  try {
    // If linked services, create network first and deploy them
    let effectiveNetwork = networkName
    let injectedEnv: Record<string, string> = {}
    if (Array.isArray(linkedServices) && linkedServices.length > 0) {
      const netName = `${safeName}-net`
      await ensureNetwork(netName)
      injectedEnv = await deployLinkedServices(linkedServices, safeName, netName, safeName)
      effectiveNetwork = netName
    }

    const userEnvKeys = new Set((Array.isArray(envVars) ? envVars : []).map((e: any) => e.key))
    const extraEnvVars = Object.entries(injectedEnv)
      .filter(([k]) => !userEnvKeys.has(k))
      .map(([k, v]) => ({ key: k, value: v }))
    const mergedEnvVars = [...(Array.isArray(envVars) ? envVars : []), ...extraEnvVars]

    const ExposedPorts: Record<string, Record<never, never>> = {}
    const PortBindings: Record<string, { HostPort: string }[]> = {}
    if (Array.isArray(ports)) {
      for (const p of ports) {
        const key = `${p.container}/${p.protocol ?? 'tcp'}`
        ExposedPorts[key] = {}
        PortBindings[key] = [{ HostPort: String(p.host) }]
      }
    }
    const Env: string[] = mergedEnvVars
      .filter((e: any) => e.key && e.value !== undefined && e.value !== '').map((e: any) => `${e.key}=${e.value}`)
    const Binds: string[] = Array.isArray(volumes)
      ? volumes.filter((v: any) => v.host && v.container).map((v: any) => `${v.host}:${v.container}`)
      : []
    const container = await docker.createContainer({
      name: safeName,
      Image: imageName,
      ExposedPorts,
      Env,
      Labels: { 'com.docker.compose.project': safeName },
      HostConfig: {
        PortBindings,
        Binds,
        RestartPolicy: { Name: restartPolicy ?? 'unless-stopped' },
      },
      ...(effectiveNetwork ? { NetworkingConfig: { EndpointsConfig: { [effectiveNetwork]: {} } } } : {}),
    } as any)
    await container.start()
    res.status(201).json(await container.inspect())
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/containers — create + start (admin only)
router.post('/', adminOnly, async (req, res) => {
  try {
    const { name, image, ports, envVars, volumes, restartPolicy, cmd, network } = req.body ?? {}

    if (!image || typeof image !== 'string' || !image.trim()) {
      return res.status(400).json({ error: 'Le champ "image" est requis' })
    }

    // Port bindings
    const ExposedPorts: Record<string, Record<never, never>> = {}
    const PortBindings: Record<string, { HostPort: string }[]> = {}

    if (Array.isArray(ports)) {
      for (const p of ports) {
        const key = `${p.container}/${p.protocol ?? 'tcp'}`
        ExposedPorts[key] = {}
        PortBindings[key] = [{ HostPort: String(p.host) }]
      }
    }

    // Env vars
    const Env: string[] = Array.isArray(envVars)
      ? envVars
          .filter((e: any) => e.key && e.value !== undefined && e.value !== '')
          .map((e: any) => `${e.key}=${e.value}`)
      : []

    // Volume binds
    const Binds: string[] = Array.isArray(volumes)
      ? volumes
          .filter((v: any) => v.host && v.container)
          .map((v: any) => `${v.host}:${v.container}`)
      : []

    // Pull the image if it is not available locally
    const imageRef = image.trim()
    try {
      await docker.getImage(imageRef).inspect()
    } catch {
      // Not found locally — pull from registry
      await new Promise<void>((resolve, reject) => {
        docker.pull(imageRef, (err: any, stream: any) => {
          if (err) return reject(err)
          docker.modem.followProgress(stream, (progressErr: any) => {
            if (progressErr) return reject(progressErr)
            resolve()
          })
        })
      })
    }

    const container = await docker.createContainer({
      name: name?.trim() || undefined,
      Image: imageRef,
      Cmd: Array.isArray(cmd) && cmd.length > 0 ? cmd : undefined,
      ExposedPorts,
      Env,
      HostConfig: {
        PortBindings,
        Binds,
        RestartPolicy: { Name: restartPolicy ?? 'no' },
        NetworkMode: network && typeof network === 'string' && network.trim() ? network.trim() : undefined,
      },
    })

    await container.start()
    const info = await container.inspect()
    res.status(201).json(info)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/containers/:id/start
router.post('/:id/start', adminOnly, async (req, res) => {
  try {
    await docker.getContainer(req.params.id).start()
    res.json({ success: true })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/containers/:id/stop
router.post('/:id/stop', adminOnly, async (req, res) => {
  try {
    await docker.getContainer(req.params.id).stop()
    res.json({ success: true })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/containers/:id/restart
router.post('/:id/restart', adminOnly, async (req, res) => {
  try {
    await docker.getContainer(req.params.id).restart()
    res.json({ success: true })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/containers/:id
router.delete('/:id', adminOnly, async (req, res) => {
  try {
    await docker.getContainer(req.params.id).remove({ force: true })
    res.json({ success: true })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router

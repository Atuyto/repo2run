import { Router, Request, Response } from 'express'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const multer = require('multer')
import path from 'path'
import fs from 'fs'
import os from 'os'
import { spawn } from 'child_process'
import { adminOnly } from '../middleware/auth'

const router = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 }, // 200 MB max
  fileFilter: (_req: any, file: any, cb: any) => {
    if (!file.originalname.toLowerCase().endsWith('.jar')) {
      return cb(new Error('Seuls les fichiers .jar sont acceptés'))
    }
    cb(null, true)
  },
})

interface Build {
  logs: string[]
  done: boolean
  error?: string
  clients: Response[]
}

const builds = new Map<string, Build>()

function pushLine(buildId: string, line: string) {
  const build = builds.get(buildId)
  if (!build) return
  build.logs.push(line)
  for (const client of build.clients) {
    client.write(`event: log\ndata: ${JSON.stringify(line)}\n\n`)
  }
}

function finishBuild(buildId: string, error?: string) {
  const build = builds.get(buildId)
  if (!build) return
  build.done = true
  build.error = error
  const event = error ? 'error' : 'done'
  const data = error ?? 'Image créée avec succès'
  for (const client of build.clients) {
    client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    client.end()
  }
  // Keep record for 10 min in case client reconnects
  setTimeout(() => builds.delete(buildId), 10 * 60 * 1000)
}

// POST /api/build/jar
router.post('/jar', adminOnly, upload.single('file'), (req: Request & { file?: any }, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'Fichier .jar requis' })

  const { imageName, tag = 'latest', javaVersion = '21' } = req.body ?? {}

  // Validate inputs to prevent injection
  if (!imageName || !/^[a-z0-9][a-z0-9._/-]*$/.test(String(imageName))) {
    return res.status(400).json({ error: "Nom d'image invalide (minuscules, chiffres, tirets)" })
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(String(tag))) {
    return res.status(400).json({ error: 'Tag invalide' })
  }
  if (!/^\d{2,3}$/.test(String(javaVersion))) {
    return res.status(400).json({ error: 'Version Java invalide' })
  }

  const buildId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const tmpDir = path.join(os.tmpdir(), `repo2run-${buildId}`)

  try {
    fs.mkdirSync(tmpDir)
    fs.writeFileSync(path.join(tmpDir, 'app.jar'), req.file.buffer)
    fs.writeFileSync(
      path.join(tmpDir, 'Dockerfile'),
      [
        `FROM eclipse-temurin:${javaVersion}-jre-alpine`,
        'COPY app.jar /app.jar',
        'ENV JAVA_OPTS=""',
        'EXPOSE 8080',
        'ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app.jar"]',
      ].join('\n'),
    )
  } catch (err: any) {
    return res.status(500).json({ error: err.message })
  }

  const fullTag = `${imageName}:${tag}`
  builds.set(buildId, { logs: [], done: false, clients: [] })
  res.json({ buildId, fullTag })

  // Spawn docker build — uses array form (no shell, no injection risk)
  const proc = spawn('docker', ['build', '-t', fullTag, '.'], { cwd: tmpDir })

  let buf = ''
  const onData = (chunk: Buffer) => {
    buf += chunk.toString('utf8')
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const line of lines) {
      if (line.trim()) pushLine(buildId, line)
    }
  }

  proc.stdout.on('data', onData)
  proc.stderr.on('data', onData)

  proc.on('close', (code) => {
    if (buf.trim()) pushLine(buildId, buf)
    fs.rmSync(tmpDir, { recursive: true, force: true })
    if (code === 0) finishBuild(buildId)
    else finishBuild(buildId, `Build échoué (code ${code})`)
  })

  proc.on('error', (err) => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
    finishBuild(buildId, `Impossible de lancer docker build : ${err.message}`)
  })
})

// GET /api/build/:buildId/logs  — SSE stream, auth via Bearer header
router.get('/:buildId/logs', (req: Request, res: Response) => {
  const build = builds.get(req.params.buildId)
  if (!build) return res.status(404).json({ error: 'Build introuvable' })

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  // Replay buffered lines
  for (const line of build.logs) {
    res.write(`event: log\ndata: ${JSON.stringify(line)}\n\n`)
  }

  if (build.done) {
    if (build.error) res.write(`event: error\ndata: ${JSON.stringify(build.error)}\n\n`)
    else res.write(`event: done\ndata: ${JSON.stringify('Image créée avec succès')}\n\n`)
    res.end()
    return
  }

  build.clients.push(res)
  req.on('close', () => {
    if (build) build.clients = build.clients.filter((c) => c !== res)
  })
})

export default router

import { Router } from 'express'
import docker from '../services/docker'
import { adminOnly } from '../middleware/auth'
import { stacks } from '../stacks'

const router = Router()

// GET /api/stacks/templates
router.get('/templates', (_req, res) => {
  res.json(stacks)
})

// POST /api/stacks/deploy — create all containers for a stack (admin only)
router.post('/deploy', adminOnly, async (req, res) => {
  const { templateId, stackName, vars } = req.body ?? {}

  const template = stacks.find((s) => s.id === templateId)
  if (!template) {
    return res.status(404).json({ error: 'Template de stack introuvable' })
  }

  if (!stackName || typeof stackName !== 'string' || !stackName.trim()) {
    return res.status(400).json({ error: 'Le champ "stackName" est requis' })
  }

  // Normalise: lowercase, replace spaces/special chars with dashes
  const normalizedName = stackName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-')

  // Merge supplied vars with defaults
  const mergedVars: Record<string, string> = {}
  for (const v of template.stackVars) {
    const supplied = vars?.[v.key]
    if (!supplied && v.required && !v.defaultValue) {
      return res.status(400).json({ error: `La variable "${v.key}" est requise` })
    }
    mergedVars[v.key] = supplied ?? v.defaultValue ?? ''
  }

  // Helper: container name for a given service role
  const cName = (role: string) => `${normalizedName}-${role}`
  const networkName = `${normalizedName}-net`

  try {
    // Create (or reuse) a dedicated bridge network for the stack
    try {
      await docker.createNetwork({ Name: networkName, Driver: 'bridge' })
    } catch {
      // Already exists — that's fine
    }

    const created: any[] = []

    for (const service of template.services) {
      const containerName = cName(service.role)

      // Resolve image name (may come from a stack var)
      const image = service.imageVar ? (mergedVars[service.imageVar] ?? service.image) : service.image

      // Pull image if not cached locally
      try {
        await docker.getImage(image).inspect()
      } catch {
        await new Promise<void>((resolve, reject) => {
          docker.pull(image, (err: any, stream: any) => {
            if (err) return reject(err)
            docker.modem.followProgress(stream, (progressErr: any) => {
              if (progressErr) return reject(progressErr)
              resolve()
            })
          })
        })
      }

      // Resolve env vars
      const Env: string[] = service.env.map((entry) => {
        let value = ''
        if (entry.stackVar)   value = mergedVars[entry.stackVar] ?? ''
        else if (entry.literal)    value = entry.literal.replace('{stackName}', normalizedName)
        else if (entry.serviceRef) {
          const refName = cName(entry.serviceRef)
          const prefix  = entry.serviceRefPrefix ?? ''
          const suffix  = entry.serviceRefSuffix ?? ''
          const varPart = entry.serviceRefVar ? (mergedVars[entry.serviceRefVar] ?? '') : ''
          value = `${prefix}${refName}${suffix}${varPart}`
        }
        return `${entry.key}=${value}`
      })

      // Resolve port bindings
      const ExposedPorts: Record<string, Record<never, never>> = {}
      const PortBindings: Record<string, { HostPort: string }[]> = {}
      for (const p of service.ports) {
        const hostPort = p.hostVar ? (mergedVars[p.hostVar] || String(p.host)) : String(p.host)
        const key = `${p.container}/${p.protocol ?? 'tcp'}`
        ExposedPorts[key] = {}
        PortBindings[key] = [{ HostPort: hostPort }]
      }

      const container = await docker.createContainer({
        name: containerName,
        Image: image,
        Cmd: service.cmd,
        ExposedPorts,
        Env,
        Labels: {
          'com.docker.compose.project': stackName,
          'com.docker.compose.service': service.role,
          'repo2run.stack': templateId,
        },
        HostConfig: {
          PortBindings,
          Binds: [],
          RestartPolicy: { Name: 'unless-stopped' },
          NetworkMode: networkName,
        },
      })

      await container.start()
      created.push(await container.inspect())
    }

    res.status(201).json({ network: networkName, containers: created })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router

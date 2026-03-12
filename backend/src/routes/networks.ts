import { Router } from 'express'
import docker from '../services/docker'
import { adminOnly } from '../middleware/auth'

const router = Router()

// GET /api/networks — list all user-created networks (excluding internal ones)
router.get('/', async (_req, res) => {
  try {
    const networks = await docker.listNetworks()
    // Expose useful fields only
    const result = networks.map((n: any) => ({
      Id: n.Id,
      Name: n.Name,
      Driver: n.Driver,
      Scope: n.Scope,
      Internal: n.Internal,
      Containers: Object.keys(n.Containers ?? {}).length,
    }))
    res.json(result)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/networks — create a new network (admin only)
router.post('/', adminOnly, async (req, res) => {
  try {
    const { name, driver = 'bridge' } = req.body ?? {}
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Le champ "name" est requis' })
    }
    const network = await docker.createNetwork({ Name: name.trim(), Driver: driver })
    const info = await network.inspect()
    res.status(201).json({ Id: info.Id, Name: info.Name, Driver: info.Driver })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router

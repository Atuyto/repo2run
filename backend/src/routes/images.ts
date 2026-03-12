import { Router } from 'express'
import docker from '../services/docker'
import { adminOnly } from '../middleware/auth'

const router = Router()

// GET /api/images
router.get('/', async (_req, res) => {
  try {
    const images = await docker.listImages({ all: false })
    res.json(images)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/images/pull
router.post('/pull', adminOnly, async (req, res) => {
  const { image } = req.body ?? {}
  if (!image || typeof image !== 'string') {
    return res.status(400).json({ error: 'Le nom de l\'image est requis' })
  }

  try {
    const stream = await docker.pull(image.trim())
    await new Promise<void>((resolve, reject) => {
      docker.modem.followProgress(stream, (err: Error | null) => {
        if (err) reject(err)
        else resolve()
      })
    })
    res.json({ success: true, message: `Image "${image}" pulled avec succès` })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/images/:id
router.delete('/:id', adminOnly, async (req, res) => {
  try {
    await docker.getImage(req.params.id).remove({ force: false })
    res.json({ success: true })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router

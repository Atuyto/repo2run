import { Router } from 'express'
import bcrypt from 'bcrypt'
import { getDb } from '../db/database'
import { signToken } from '../middleware/auth'

const router = Router()

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body ?? {}
  if (!username || !password) {
    return res.status(400).json({ error: 'Identifiant et mot de passe requis' })
  }

  const db = getDb()
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any
  if (!user) {
    return res.status(401).json({ error: 'Identifiants invalides' })
  }

  const valid = await bcrypt.compare(String(password), user.password_hash)
  if (!valid) {
    return res.status(401).json({ error: 'Identifiants invalides' })
  }

  const payload = { userId: user.id, username: user.username, role: user.role }
  const token = signToken(payload)

  res.json({
    token,
    user: { id: user.id, username: user.username, role: user.role },
  })
})

export default router

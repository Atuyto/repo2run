import { Router } from 'express'
import bcrypt from 'bcrypt'
import { getDb } from '../db/database'
import { adminOnly } from '../middleware/auth'

const router = Router()

// All user management routes are admin-only
router.use(adminOnly)

// GET /api/users
router.get('/', (_req, res) => {
  const users = getDb()
    .prepare('SELECT id, username, role, created_at FROM users ORDER BY id ASC')
    .all()
  res.json(users)
})

// POST /api/users
router.post('/', async (req, res) => {
  const { username, password, role } = req.body ?? {}
  if (!username || !password) {
    return res.status(400).json({ error: 'Identifiant et mot de passe requis' })
  }
  if (role && !['admin', 'viewer'].includes(role)) {
    return res.status(400).json({ error: 'Rôle invalide (admin | viewer)' })
  }

  const db = getDb()
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(String(username))) {
    return res.status(409).json({ error: 'Cet identifiant est déjà utilisé' })
  }

  const hash = await bcrypt.hash(String(password), 10)
  const result = db
    .prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
    .run(String(username), hash, role ?? 'viewer')

  const user = db
    .prepare('SELECT id, username, role, created_at FROM users WHERE id = ?')
    .get(result.lastInsertRowid)
  res.status(201).json(user)
})

// PATCH /api/users/:id
router.patch('/:id', async (req, res) => {
  const { password, role } = req.body ?? {}
  const db = getDb()

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id)
  if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' })

  if (role !== undefined) {
    if (!['admin', 'viewer'].includes(role)) {
      return res.status(400).json({ error: 'Rôle invalide' })
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id)
  }

  if (password) {
    const hash = await bcrypt.hash(String(password), 10)
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id)
  }

  const updated = db
    .prepare('SELECT id, username, role, created_at FROM users WHERE id = ?')
    .get(req.params.id)
  res.json(updated)
})

// DELETE /api/users/:id
router.delete('/:id', (req, res) => {
  if (String(req.params.id) === String(req.user?.userId)) {
    return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte' })
  }
  const result = getDb().prepare('DELETE FROM users WHERE id = ?').run(req.params.id)
  if (result.changes === 0) return res.status(404).json({ error: 'Utilisateur introuvable' })
  res.json({ success: true })
})

export default router

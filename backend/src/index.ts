import express from 'express'
import http from 'http'
import { Server as SocketIOServer } from 'socket.io'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { initDatabase } from './db/database'
import { verifyToken } from './middleware/auth'
import { startSocketServer } from './services/stats'
import authRouter from './routes/auth'
import containersRouter from './routes/containers'
import imagesRouter from './routes/images'
import usersRouter from './routes/users'
import networksRouter from './routes/networks'
import stacksRouter from './routes/stacks'
import composeRouter from './routes/compose'

const app = express()
const server = http.createServer(app)

const io = new SocketIOServer(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
})

// ─── HTTP Middleware ──────────────────────────────────────────────────────────
app.set('trust proxy', 1)
app.use(helmet({ contentSecurityPolicy: false }))
app.use(cors())
app.use(express.json())

// ─── Rate limit on auth ───────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 20,
  message: { error: 'Trop de tentatives de connexion, réessayez dans 15 minutes' },
  standardHeaders: true,
  legacyHeaders: false,
})

// ─── Database ─────────────────────────────────────────────────────────────────
initDatabase()

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', authLimiter, authRouter)
app.use('/api/containers', (req, res, next) => {
  // authMiddleware applied inside each route file; imported here for consistency
  next()
}, require('./middleware/auth').authMiddleware, containersRouter)
app.use('/api/images',    require('./middleware/auth').authMiddleware, imagesRouter)
app.use('/api/users',     require('./middleware/auth').authMiddleware, usersRouter)
app.use('/api/networks',  require('./middleware/auth').authMiddleware, networksRouter)
app.use('/api/stacks',    require('./middleware/auth').authMiddleware, stacksRouter)
app.use('/api/compose',   require('./middleware/auth').authMiddleware, composeRouter)
app.get('/api/health',    (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }))

// ─── Socket.IO auth ───────────────────────────────────────────────────────────
io.use((socket, next) => {
  const token =
    socket.handshake.auth?.token ??
    socket.handshake.headers?.authorization?.replace('Bearer ', '')
  if (!token) return next(new Error('Authentification requise'))
  try {
    socket.data.user = verifyToken(String(token))
    next()
  } catch {
    next(new Error('Token invalide'))
  }
})

// ─── Start real-time stats broadcasting ──────────────────────────────────────
startSocketServer(io)

// ─── Start server ─────────────────────────────────────────────────────────────
const PORT = Number(process.env.PORT) || 3000
server.listen(PORT, () => {
  console.log(`[Repo2Run] Backend listening on port ${PORT}`)
})

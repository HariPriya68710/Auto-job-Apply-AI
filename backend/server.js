/**
 * AutoApply AI — Node.js/Express Server (Ollama-powered, FREE)
 */
require('dotenv').config({ path: '../.env' })
const express    = require('express')
const cors       = require('cors')
const helmet     = require('helmet')
const morgan     = require('morgan')
const http       = require('http')
const { WebSocketServer } = require('ws')
const { PrismaClient }    = require('@prisma/client')

const authRoutes         = require('./routes/auth')
const jobRoutes          = require('./routes/jobs')
const resumeRoutes       = require('./routes/resume')
const applicationRoutes  = require('./routes/applications')
const analyticsRoutes    = require('./routes/analytics')
const agentRoutes        = require('./routes/agent')
const modelsRoutes       = require('./routes/models')
const { rateLimiter }    = require('./middleware/rateLimiter')
const { errorHandler }   = require('./middleware/errorHandler')
const logger             = require('./utils/logger')
const wsManager          = require('./services/wsManager')

const app    = express()
const server = http.createServer(app)
const prisma = new PrismaClient()

// Middleware
app.use(helmet({ contentSecurityPolicy: false }))
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.FRONTEND_URL
    : ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
}))
app.use(morgan('dev'))
app.use(express.json({ limit: '20mb' }))
app.use(express.urlencoded({ extended: true }))
app.use('/api/', rateLimiter)
app.use((req, _res, next) => { req.prisma = prisma; next() })

// Routes
app.use('/api/auth',         authRoutes)
app.use('/api/jobs',         jobRoutes)
app.use('/api/resume',       resumeRoutes)
app.use('/api/applications', applicationRoutes)
app.use('/api/analytics',    analyticsRoutes)
app.use('/api/agent',        agentRoutes)
app.use('/api/models',       modelsRoutes)
app.use('/uploads',          express.static('uploads'))

app.get('/health', (_req, res) => res.json({ status: 'ok', version: '3.0.0', ai: 'ollama (free)' }))
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }))
app.use(errorHandler)

// WebSocket
const wss = new WebSocketServer({ server, path: '/ws' })
wsManager.init(wss)

// Start
const PORT = process.env.PORT || 8000
server.listen(PORT, async () => {
  await prisma.$connect()
  logger.info(`✅ AutoApply AI backend → http://localhost:${PORT}`)
  logger.info(`📡 WebSocket → ws://localhost:${PORT}/ws`)
  logger.info(`🆓 AI engine: Ollama (free, local)`)
})

process.on('SIGTERM', async () => {
  await prisma.$disconnect()
  server.close(() => process.exit(0))
})

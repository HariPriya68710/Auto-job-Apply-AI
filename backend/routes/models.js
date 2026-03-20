/**
 * AutoApply AI — Models Routes (proxy to ML service)
 * All model management goes through Python ML service
 * which talks directly to Ollama.
 */
const router = require('express').Router()
const { authenticate } = require('../middleware/auth')
const mlClient = require('../services/mlClient')

// GET /api/models/ — list all models
router.get('/', authenticate, async (req, res, next) => {
  try {
    const result = await mlClient.get('/models/')
    res.json(result.data)
  } catch (err) {
    res.status(503).json({ error: 'ML service unreachable', details: err.message })
  }
})

// DELETE /api/models/:name — delete a model
router.delete('/:name', authenticate, async (req, res, next) => {
  try {
    const result = await mlClient.delete(`/models/${req.params.name}`)
    res.json(result.data)
  } catch (err) { next(err) }
})

// POST /api/models/set-chat/:name
router.post('/set-chat/:name', authenticate, async (req, res, next) => {
  try {
    const result = await mlClient.post(`/models/set-chat/${req.params.name}`)
    res.json(result.data)
  } catch (err) { next(err) }
})

// POST /api/models/set-embed/:name
router.post('/set-embed/:name', authenticate, async (req, res, next) => {
  try {
    const result = await mlClient.post(`/models/set-embed/${req.params.name}`)
    res.json(result.data)
  } catch (err) { next(err) }
})

// POST /api/models/benchmark
router.post('/benchmark', authenticate, async (req, res, next) => {
  try {
    const result = await mlClient.post('/models/benchmark')
    res.json(result.data)
  } catch (err) { next(err) }
})

module.exports = router

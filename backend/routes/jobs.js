/**
 * AutoApply AI — Jobs Routes (Fixed apply flow)
 * Now properly triggers browser automation AND saves to DB.
 */
const router = require('express').Router()
const { authenticate } = require('../middleware/auth')
const mlClient = require('../services/mlClient')
const jobQueue = require('../services/jobQueue')
const logger = require('../utils/logger')

// GET /api/jobs
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page = 1, perPage = 20, minScore, platform, decision } = req.query
    const skip = (parseInt(page) - 1) * parseInt(perPage)
    const where = { userId: req.user.id }
    if (minScore) where.relevanceScore = { gte: parseInt(minScore) }
    if (platform) where.platform = platform
    if (decision) where.decision = decision

    const [jobs, total] = await Promise.all([
      req.prisma.job.findMany({
        where, skip, take: parseInt(perPage),
        orderBy: [{ relevanceScore: 'desc' }, { scrapedAt: 'desc' }],
      }),
      req.prisma.job.count({ where }),
    ])

    res.json({
      jobs: jobs.map(j => ({ ...j, rawData: JSON.parse(j.rawData || '{}') })),
      total, page: parseInt(page),
      perPage: parseInt(perPage),
      pages: Math.ceil(total / parseInt(perPage)),
    })
  } catch (err) { next(err) }
})

// GET /api/jobs/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const job = await req.prisma.job.findFirst({ where: { id: req.params.id, userId: req.user.id } })
    if (!job) return res.status(404).json({ error: 'Job not found' })
    res.json({ ...job, rawData: JSON.parse(job.rawData || '{}') })
  } catch (err) { next(err) }
})

// POST /api/jobs/search
router.post('/search', authenticate, async (req, res, next) => {
  try {
    const { query, location, platforms = ['linkedin'], filters = {} } = req.body
    if (!query || !location) return res.status(400).json({ error: 'query and location required' })

    const taskId = await jobQueue.enqueue('search_jobs', {
      userId: req.user.id, query, location, platforms, filters,
    })

    await req.prisma.auditLog.create({
      data: {
        userId: req.user.id, action: 'job_search', entityType: 'search', entityId: taskId,
        details: JSON.stringify({ query, location, platforms }),
      },
    })
    res.status(202).json({ taskId, status: 'queued', message: `Searching for "${query}" in ${location}` })
  } catch (err) { next(err) }
})

// POST /api/jobs/:id/score
router.post('/:id/score', authenticate, async (req, res, next) => {
  try {
    const job = await req.prisma.job.findFirst({ where: { id: req.params.id, userId: req.user.id } })
    if (!job) return res.status(404).json({ error: 'Job not found' })
    const prefs = await req.prisma.userPreferences.findUnique({ where: { userId: req.user.id } })
    const result = await mlClient.post('/score-job', {
      job: { title: job.title, company: job.company, description: job.description, location: job.location },
      candidate: {
        skills: prefs ? JSON.parse(prefs.skills) : [],
        experience_years: prefs?.experienceYears || 1,
        target_roles: prefs ? JSON.parse(prefs.targetRoles) : [],
      },
      min_score: prefs?.minMatchScore || 65,
    })
    const { total_score, decision, skill_match_score } = result.data
    await req.prisma.job.update({
      where: { id: job.id },
      data: { relevanceScore: total_score, skillMatchScore: skill_match_score, decision },
    })
    res.json({ jobId: job.id, score: total_score, decision, skillMatchScore: skill_match_score })
  } catch (err) { next(err) }
})

// POST /api/jobs/:id/apply
router.post('/:id/apply', authenticate, async (req, res, next) => {
  try {
    const { resumeId, coverLetter } = req.body
    const { prisma } = req

    // Daily limit check
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const appliedToday = await prisma.application.count({
      where: { userId: req.user.id, status: 'applied', appliedAt: { gte: today } },
    })
    const prefs = await prisma.userPreferences.findUnique({ where: { userId: req.user.id } })
    const limit = prefs?.maxAppsPerDay || parseInt(process.env.MAX_APPS_PER_DAY) || 10
    if (appliedToday >= limit) {
      return res.status(429).json({ error: `Daily limit of ${limit} applications reached` })
    }

    const job = await prisma.job.findFirst({ where: { id: req.params.id, userId: req.user.id } })
    if (!job) return res.status(404).json({ error: 'Job not found' })

    const manualApproval = prefs?.manualApproval ?? (process.env.MANUAL_APPROVAL_MODE !== 'false')
    const status = manualApproval ? 'manual_review' : 'pending'

    const application = await prisma.application.create({
      data: {
        userId: req.user.id, jobId: job.id,
        resumeId: resumeId || null,
        coverLetter: coverLetter || null,
        matchScore: job.relevanceScore,
        status,
      },
    })

    await prisma.auditLog.create({
      data: {
        userId: req.user.id, action: 'apply', entityType: 'job', entityId: job.id,
        details: JSON.stringify({ company: job.company, title: job.title, platform: job.platform }),
      },
    })

    // Queue actual browser automation (only if not manual review)
    let taskId = null
    if (!manualApproval) {
      // Get default resume file path
      const resume = await prisma.resume.findFirst({
        where: { userId: req.user.id, ...(resumeId ? { id: resumeId } : { isDefault: true }) }
      })

      taskId = await jobQueue.enqueue('apply_to_job', {
        applicationId: application.id,
        userId: req.user.id,
        jobId: job.id,
        jobUrl: job.jobUrl,
        platform: job.platform,
        resumeFilePath: resume?.filePath || null,
        resumeText: resume?.rawText || '',
      })
      await prisma.application.update({ where: { id: application.id }, data: { taskId } })
    }

    res.status(202).json({
      applicationId: application.id,
      status,
      taskId,
      manualApprovalRequired: manualApproval,
      message: manualApproval
        ? '📋 Added to review queue — approve in Applications tab'
        : '🚀 Browser automation started — check AI Agent terminal for live progress',
    })
  } catch (err) { next(err) }
})

// POST /api/jobs/:id/approve — approve a manual_review application
router.post('/:id/approve', authenticate, async (req, res, next) => {
  try {
    const { applicationId } = req.body
    const { prisma } = req
    const app = await prisma.application.findFirst({
      where: { id: applicationId, userId: req.user.id },
      include: { job: true, resume: true },
    })
    if (!app) return res.status(404).json({ error: 'Application not found' })

    const taskId = await jobQueue.enqueue('apply_to_job', {
      applicationId: app.id,
      userId: req.user.id,
      jobId: app.jobId,
      jobUrl: app.job.jobUrl,
      platform: app.job.platform,
      resumeFilePath: app.resume?.filePath || null,
      resumeText: app.resume?.rawText || '',
    })

    await prisma.application.update({ where: { id: app.id }, data: { status: 'pending', taskId } })
    res.json({ taskId, status: 'queued', message: 'Application approved and queued for submission' })
  } catch (err) { next(err) }
})

// GET /api/jobs/tasks/:taskId
router.get('/tasks/:taskId', authenticate, async (req, res, next) => {
  try {
    const status = await jobQueue.getStatus(req.params.taskId)
    res.json(status)
  } catch (err) { next(err) }
})

module.exports = router
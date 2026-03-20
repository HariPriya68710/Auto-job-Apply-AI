/**
 * AutoApply AI — Job Queue (v4 - Full fix)
 * 1. Saves scraped jobs to DB so Job Board shows them
 * 2. Actually calls Playwright browser automation on apply
 * 3. Updates application status after real submission
 * 4. Loads candidate profile for accurate scoring
 */
const { v4: uuid } = require('uuid')
const logger = require('../utils/logger')
const mlClient = require('./mlClient')
const wsManager = require('./wsManager')
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()
const tasks = new Map()
const cancelled = new Set()

async function enqueue(type, payload) {
  const taskId = uuid()
  tasks.set(taskId, { id: taskId, type, status: 'queued', payload, createdAt: new Date() })
  setImmediate(() => runTask(taskId, type, payload))
  return taskId
}

async function runTask(taskId, type, payload) {
  if (cancelled.has(taskId)) return
  tasks.set(taskId, { ...tasks.get(taskId), status: 'running', startedAt: new Date() })
  try {
    let result
    if      (type === 'search_jobs')  result = await runSearchJobs(taskId, payload)
    else if (type === 'apply_to_job') result = await runApplyJob(taskId, payload)
    else if (type === 'agent_loop')   result = await runAgentLoop(taskId, payload)
    tasks.set(taskId, { ...tasks.get(taskId), status: 'success', result, finishedAt: new Date() })
    wsManager.send(payload.userId, 'task_complete', { taskId, result })
  } catch (err) {
    logger.error('Task failed', { taskId, type, error: err.message })
    tasks.set(taskId, { ...tasks.get(taskId), status: 'failed', error: err.message })
    wsManager.send(payload.userId, 'task_failed', { taskId, error: err.message })
  }
}

async function loadCandidateProfile(userId) {
  try {
    const prefs  = await prisma.userPreferences.findUnique({ where: { userId } })
    const resume = await prisma.resume.findFirst({ where: { userId, isDefault: true } })
    let skills = prefs?.skills ? JSON.parse(prefs.skills) : []
    const targetRoles = prefs?.targetRoles ? JSON.parse(prefs.targetRoles) : []
    const resumeText = resume?.rawText || ''

    // Auto-extract skills from resume if none set in preferences
    if (skills.length === 0 && resumeText) {
      const techKeywords = [
        'Python','JavaScript','TypeScript','React','Node.js','Express','FastAPI',
        'MongoDB','PostgreSQL','MySQL','Redis','Docker','Git','AWS','GCP',
        'Next.js','Vue','Angular','GraphQL','REST','SQL','NoSQL','Java','C++',
        'LLM','OpenAI','Playwright','Flask','Django','Kubernetes','Linux',
        'HTML','CSS','Tailwind','Firebase','WebSocket','WebRTC','JWT','Prisma'
      ]
      skills = techKeywords.filter(kw => resumeText.toLowerCase().includes(kw.toLowerCase()))
    }
    return {
      skills,
      experience_years: prefs?.experienceYears || 1,
      target_roles: targetRoles,
      resume_text: resumeText.substring(0, 2000),
      resume_file_path: resume?.filePath || null,
    }
  } catch (err) {
    logger.warn('Could not load profile', { error: err.message })
    return { skills: [], experience_years: 1, target_roles: [], resume_text: '', resume_file_path: null }
  }
}

// ── Save jobs to database ──────────────────────────────────────────────────
async function saveJobsToDB(userId, jobs) {
  let saved = 0
  for (const job of jobs) {
    try {
      await prisma.job.upsert({
        where: {
          userId_platform_platformJobId: {
            userId,
            platform: job.platform,
            platformJobId: job.platform_job_id || job.platformJobId || uuid().substring(0, 8),
          }
        },
        update: {
          title: job.title,
          company: job.company,
          location: job.location || '',
          description: job.description || '',
          salary: job.salary || '',
          jobUrl: job.job_url || job.jobUrl || '',
          easyApply: job.easy_apply || false,
          scrapedAt: new Date(),
        },
        create: {
          userId,
          platform: job.platform,
          platformJobId: job.platform_job_id || job.platformJobId || uuid().substring(0, 8),
          title: job.title,
          company: job.company,
          location: job.location || '',
          description: job.description || '',
          salary: job.salary || '',
          jobUrl: job.job_url || job.jobUrl || '',
          easyApply: job.easy_apply || false,
          jobType: job.job_type || '',
          rawData: JSON.stringify(job),
        },
      })
      saved++
    } catch (err) {
      logger.debug('Job upsert failed', { title: job.title, error: err.message })
    }
  }
  return saved
}

// ── Search Jobs ────────────────────────────────────────────────────────────
async function runSearchJobs(taskId, payload) {
  const { userId, query, location, platforms, filters } = payload
  wsManager.send(userId, 'log', { type: 'info', message: `🔍 Searching: "${query}" in ${location}` })
  try {
    const result = await mlClient.post('/search-jobs', { query, location, platforms, filters })
    const jobs = result.data.jobs || []
    if (jobs.length > 0) {
      const saved = await saveJobsToDB(userId, jobs)
      wsManager.send(userId, 'log', { type: 'success', message: `✅ Found ${jobs.length} jobs — ${saved} saved to Job Board` })
    } else {
      wsManager.send(userId, 'log', { type: 'warning', message: `⚠ Found 0 jobs — check credentials in .env` })
    }
    wsManager.send(userId, 'jobs_found', { count: jobs.length, jobs })
    return { jobsFound: jobs.length }
  } catch (err) {
    wsManager.send(userId, 'log', { type: 'error', message: `❌ Search failed: ${err.message}` })
    throw err
  }
}

// ── Apply to Job (Real Browser Automation) ─────────────────────────────────
async function runApplyJob(taskId, payload) {
  const { userId, applicationId, jobId, jobUrl, platform, resumeFilePath, resumeText } = payload
  wsManager.send(userId, 'log', { type: 'info', message: `🌐 Opening LinkedIn Easy Apply...` })

  try {
    // Call Python ML service to run Playwright browser automation
    const result = await mlClient.post('/apply-job', {
      job_id: jobId,
      job_url: jobUrl,
      platform: platform,
      resume_file_path: resumeFilePath,
      resume_text: resumeText || '',
      application_id: applicationId,
    })

    const status = result.data.status
    const newDbStatus = status === 'applied'         ? 'applied'
                      : status === 'pending_review'  ? 'manual_review'
                      : 'failed'

    // Update application status in DB
    if (applicationId) {
      await prisma.application.update({
        where: { id: applicationId },
        data: {
          status: newDbStatus,
          appliedAt: status === 'applied' ? new Date() : null,
          errorMessage: status === 'failed' ? result.data.reason : null,
          questionsAnswered: JSON.stringify(result.data.questions_answered || []),
        },
      })
    }

    wsManager.send(userId, 'log', {
      type: status === 'applied' ? 'success' : 'warning',
      message: status === 'applied'
        ? `🎉 APPLICATION SUBMITTED on LinkedIn!`
        : status === 'pending_review'
        ? `📋 Added to review queue (manual approval needed)`
        : `⚠ ${result.data.reason || 'Could not complete application'}`,
    })

    return result.data
  } catch (err) {
    if (applicationId) {
      await prisma.application.update({
        where: { id: applicationId },
        data: { status: 'failed', errorMessage: err.message },
      }).catch(() => {})
    }
    wsManager.send(userId, 'log', { type: 'error', message: `❌ Apply failed: ${err.message}` })
    throw err
  }
}

// ── Agent Loop ─────────────────────────────────────────────────────────────
async function runAgentLoop(taskId, payload) {
  const { userId, query, location, platforms, maxApplications, minScore } = payload
  const stats = { searched: 0, applied: 0, skipped: 0, pendingReview: 0 }

  wsManager.send(userId, 'log', { type: 'info', message: `🤖 Agent starting: "${query}" in ${location}` })
  wsManager.send(userId, 'log', { type: 'info', message: `⚙  Min score: ${minScore} | Max apps: ${maxApplications}` })

  const profile = await loadCandidateProfile(userId)
  if (profile.skills.length > 0) {
    wsManager.send(userId, 'log', { type: 'info', message: `👤 Profile: ${profile.skills.length} skills (${profile.skills.slice(0,4).join(', ')}…)` })
  } else {
    wsManager.send(userId, 'log', { type: 'warning', message: `⚠ No skills found — upload resume on Resume AI page for better scoring` })
  }

  // 1. Search
  let jobs = []
  try {
    wsManager.send(userId, 'log', { type: 'info', message: `📡 Connecting to ${platforms.join(', ')}...` })
    const searchResult = await mlClient.post('/search-jobs', { query, location, platforms, filters: {} })
    jobs = searchResult.data.jobs || []
    stats.searched = jobs.length

    if (jobs.length === 0) {
      wsManager.send(userId, 'log', { type: 'warning', message: `⚠ Found 0 jobs — check LINKEDIN_EMAIL/PASSWORD in .env` })
    } else {
      const saved = await saveJobsToDB(userId, jobs)
      wsManager.send(userId, 'log', { type: 'success', message: `✅ Found ${jobs.length} jobs — ${saved} saved to Job Board` })
    }
  } catch (err) {
    wsManager.send(userId, 'log', { type: 'error', message: `❌ Search error: ${err.message}` })
    wsManager.send(userId, 'agent_complete', stats)
    return stats
  }

  // 2. Score and apply
  const manualApproval = process.env.MANUAL_APPROVAL_MODE !== 'false'
  let applied = 0

  for (const job of jobs) {
    if (cancelled.has(taskId)) break
    if (applied >= maxApplications) break

    wsManager.send(userId, 'log', { type: 'info', message: `🧠 Scoring: ${job.title} @ ${job.company}` })

    // Score the job
    let total_score = 0, decision = 'skip'
    try {
      const scoreResult = await mlClient.post('/score-job', {
        job: {
          title: job.title, company: job.company,
          description: job.description || `${job.title} at ${job.company}`,
          location: job.location,
        },
        candidate: profile,
        min_score: minScore,
      })
      total_score = scoreResult.data.total_score || 0
      decision    = scoreResult.data.decision    || 'skip'
    } catch {
      const desc = `${job.title} ${job.description || ''}`.toLowerCase()
      const matched = profile.skills.filter(s => desc.includes(s.toLowerCase()))
      total_score = Math.min(Math.round((matched.length / Math.max(profile.skills.length, 1)) * 100), 100)
      decision = total_score >= minScore ? 'apply' : total_score >= 40 ? 'manual_review' : 'skip'
    }

    // Update job score in DB
    try {
      await prisma.job.updateMany({
        where: { userId, platform: job.platform, platformJobId: job.platform_job_id || '' },
        data: { relevanceScore: total_score, decision },
      })
    } catch { /* non-fatal */ }

    if (decision === 'skip' || total_score < minScore) {
      stats.skipped++
      wsManager.send(userId, 'log', { type: 'info', message: `⏭  Skipped (${total_score}/100): ${job.title} @ ${job.company}` })
      continue
    }

    wsManager.send(userId, 'log', { type: 'success', message: `✅ Match ${total_score}/100: ${job.title} @ ${job.company} → ${decision.toUpperCase()}` })

    // Find the saved job in DB to get its UUID
    const dbJob = await prisma.job.findFirst({
      where: { userId, platform: job.platform, platformJobId: job.platform_job_id || '' }
    }).catch(() => null)

    if (!dbJob) {
      wsManager.send(userId, 'log', { type: 'warning', message: `⚠ Could not find job in DB, skipping apply` })
      stats.skipped++
      continue
    }

    // Create application record
    const application = await prisma.application.create({
      data: {
        userId, jobId: dbJob.id,
        resumeId: null,
        matchScore: total_score,
        status: manualApproval ? 'manual_review' : 'pending',
      },
    }).catch(() => null)

    if (decision === 'manual_review' || manualApproval) {
      stats.pendingReview++
      wsManager.send(userId, 'log', { type: 'warning', message: `📋 Added to review queue: ${job.company}` })
    } else {
      // Actually run browser automation
      applied++
      stats.applied++
      wsManager.send(userId, 'log', { type: 'info', message: `🌐 Opening LinkedIn Easy Apply for ${job.company}...` })

      try {
        const applyResult = await mlClient.post('/apply-job', {
          job_id: dbJob.id,
          job_url: job.job_url || job.jobUrl || '',
          platform: job.platform,
          resume_file_path: profile.resume_file_path,
          resume_text: profile.resume_text,
          application_id: application?.id,
        })

        if (applyResult.data.status === 'applied') {
          wsManager.send(userId, 'log', { type: 'success', message: `🎉 SUBMITTED on LinkedIn: ${job.title} @ ${job.company}` })
          if (application) {
            await prisma.application.update({
              where: { id: application.id },
              data: { status: 'applied', appliedAt: new Date() },
            }).catch(() => {})
          }
        } else {
          wsManager.send(userId, 'log', { type: 'warning', message: `⚠ Apply result: ${applyResult.data.reason || applyResult.data.status}` })
          if (application) {
            await prisma.application.update({
              where: { id: application.id },
              data: { status: applyResult.data.status === 'pending_review' ? 'manual_review' : 'failed' },
            }).catch(() => {})
          }
        }
      } catch (err) {
        wsManager.send(userId, 'log', { type: 'error', message: `❌ Browser apply failed: ${err.message}` })
        stats.applied--
        stats.skipped++
      }
    }
  }

  wsManager.send(userId, 'log', { type: 'info', message: `📊 Done: ${stats.applied} applied, ${stats.pendingReview} pending review, ${stats.skipped} skipped` })
  wsManager.send(userId, 'agent_complete', stats)
  return stats
}

async function getStatus(taskId) {
  const task = tasks.get(taskId)
  if (!task) return { taskId, status: 'not_found' }
  return { taskId, status: task.status, result: task.result, error: task.error }
}

async function cancel(taskId) {
  cancelled.add(taskId)
  const t = tasks.get(taskId)
  if (t) tasks.set(taskId, { ...t, status: 'cancelled' })
}

module.exports = { enqueue, getStatus, cancel }
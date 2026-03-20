/**
 * AutoApply AI — Agent Routes (autonomous mode)
 */
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const jobQueue = require('../services/jobQueue');
const wsManager = require('../services/wsManager');

// Track running agents per user
const runningAgents = new Map();

// POST /api/agent/start
router.post('/start', authenticate, async (req, res, next) => {
  try {
    const { query, location, platforms = ['linkedin'], maxApplications = 5, minScore = 65 } = req.body;
    const prefs = await req.prisma.userPreferences.findUnique({ where: { userId: req.user.id } });

    if (!prefs?.autoApplyEnabled && prefs?.manualApproval !== false) {
      wsManager.send(req.user.id, 'log', { type: 'warning', message: '⚠️ Manual approval mode is ON — applications will require review' });
    }

    const taskId = await jobQueue.enqueue('agent_loop', {
      userId: req.user.id,
      query, location, platforms,
      maxApplications: Math.min(maxApplications, prefs?.maxAppsPerDay || 10),
      minScore: Math.max(minScore, prefs?.minMatchScore || 65),
    });

    runningAgents.set(req.user.id, taskId);
    wsManager.send(req.user.id, 'agent_started', { taskId });

    await req.prisma.auditLog.create({
      data: {
        userId: req.user.id,
        action: 'agent_start',
        entityType: 'agent',
        entityId: taskId,
        details: JSON.stringify({ query, location, platforms }),
      },
    });

    res.status(202).json({ taskId, status: 'running', message: '🤖 AI Agent started' });
  } catch (err) { next(err); }
});

// POST /api/agent/stop
router.post('/stop', authenticate, async (req, res, next) => {
  try {
    const taskId = runningAgents.get(req.user.id);
    if (taskId) {
      await jobQueue.cancel(taskId);
      runningAgents.delete(req.user.id);
      wsManager.send(req.user.id, 'agent_stopped', {});
    }
    res.json({ stopped: true });
  } catch (err) { next(err); }
});

// GET /api/agent/status
router.get('/status', authenticate, async (req, res) => {
  const taskId = runningAgents.get(req.user.id);
  res.json({ running: !!taskId, taskId: taskId || null });
});

module.exports = router;

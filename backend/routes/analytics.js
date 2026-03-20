/**
 * AutoApply AI — Analytics Routes
 */
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { subDays, startOfDay } = require('date-fns');

router.get('/summary', authenticate, async (req, res, next) => {
  try {
    const { prisma, user } = req;
    const uid = user.id;

    // Aggregate by status
    const apps = await prisma.application.groupBy({
      by: ['status'],
      where: { userId: uid },
      _count: { id: true },
    });

    const stats = {};
    apps.forEach(({ status, _count }) => { stats[status] = _count.id; });

    const applied = stats.applied || 0;
    const interviews = stats.interview || 0;

    // Jobs analyzed
    const totalJobs = await prisma.job.count({ where: { userId: uid } });

    // Weekly activity
    const since = subDays(new Date(), 7);
    const weeklyApps = await prisma.application.findMany({
      where: { userId: uid, status: 'applied', appliedAt: { gte: since } },
      select: { appliedAt: true },
    });

    const weeklyMap = {};
    weeklyApps.forEach(a => {
      const d = a.appliedAt?.toISOString().split('T')[0];
      if (d) weeklyMap[d] = (weeklyMap[d] || 0) + 1;
    });

    const weekly = Array.from({ length: 7 }, (_, i) => {
      const d = subDays(new Date(), 6 - i).toISOString().split('T')[0];
      return { date: d, count: weeklyMap[d] || 0, day: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(d).getDay()] };
    });

    res.json({
      totalApplied: applied,
      pendingReview: stats.manual_review || 0,
      interviews,
      offers: stats.offer || 0,
      rejected: stats.rejected || 0,
      skipped: stats.skipped || 0,
      successRate: applied > 0 ? Math.round((interviews / applied) * 100 * 10) / 10 : 0,
      totalJobsAnalyzed: totalJobs,
      applicationsThisWeek: weekly,
    });
  } catch (err) { next(err); }
});

router.get('/activity', authenticate, async (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const since = subDays(new Date(), days);
    const apps = await req.prisma.application.findMany({
      where: { userId: req.user.id, appliedAt: { gte: since } },
      select: { appliedAt: true, status: true },
    });
    res.json({ activity: apps, periodDays: days });
  } catch (err) { next(err); }
});

router.get('/audit-log', authenticate, async (req, res, next) => {
  try {
    const logs = await req.prisma.auditLog.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ logs });
  } catch (err) { next(err); }
});

module.exports = router;


// GET /api/analytics/ai-status — check Ollama health
router.get('/ai-status', authenticate, async (req, res, next) => {
  try {
    const mlClient = require('../services/mlClient');
    const result = await mlClient.get('/health');
    res.json(result.data);
  } catch (err) {
    res.json({ status: 'error', message: 'ML service unreachable', fix: 'Run: cd ml-service && uvicorn main:app --port 8001' });
  }
});

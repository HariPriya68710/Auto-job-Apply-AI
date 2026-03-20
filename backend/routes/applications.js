/**
 * AutoApply AI — Applications Routes
 */
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');

router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page = 1, perPage = 20, status } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(perPage);
    const where = { userId: req.user.id };
    if (status) where.status = status;

    const [apps, total] = await Promise.all([
      req.prisma.application.findMany({
        where, skip, take: parseInt(perPage),
        orderBy: { createdAt: 'desc' },
        include: { job: true, resume: { select: { id: true, name: true } } },
      }),
      req.prisma.application.count({ where }),
    ]);

    res.json({ applications: apps, total, page: parseInt(page), pages: Math.ceil(total / parseInt(perPage)) });
  } catch (err) { next(err); }
});

router.patch('/:id/status', authenticate, async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    const valid = ['pending','applied','skipped','failed','manual_review','interview','rejected','offer'];
    if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const app = await req.prisma.application.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { status, notes, ...(status === 'applied' ? { appliedAt: new Date() } : {}) },
    });
    res.json({ updated: app.count > 0 });
  } catch (err) { next(err); }
});

router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    await req.prisma.application.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    res.json({ deleted: true });
  } catch (err) { next(err); }
});

module.exports = router;

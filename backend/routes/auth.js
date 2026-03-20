/**
 * AutoApply AI — Auth Routes
 * POST /api/auth/register
 * POST /api/auth/login
 * GET  /api/auth/me
 * PATCH /api/auth/preferences
 */

const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { authenticate } = require('../middleware/auth');

const signToken = (user) => jwt.sign(
  { id: user.id, email: user.email },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
);

// POST /api/auth/register
router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('name').notEmpty().trim(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password, name } = req.body;
    const { prisma } = req;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { email, name, passwordHash },
    });

    // Create default preferences
    await prisma.userPreferences.create({ data: { userId: user.id } });

    const token = signToken(user);
    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (err) { next(err); }
});

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password } = req.body;
    const { prisma } = req;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !await bcrypt.compare(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (!user.isActive) return res.status(403).json({ error: 'Account deactivated' });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'login',
        entityType: 'user',
        entityId: user.id,
        details: JSON.stringify({ email }),
        ipAddress: req.ip,
      },
    });

    const token = signToken(user);
    res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) { next(err); }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await req.prisma.user.findUnique({
      where: { id: req.user.id },
      include: { preferences: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      preferences: user.preferences ? {
        ...user.preferences,
        targetRoles: JSON.parse(user.preferences.targetRoles),
        skills: JSON.parse(user.preferences.skills),
        targetLocations: JSON.parse(user.preferences.targetLocations),
        platforms: JSON.parse(user.preferences.platforms),
        blacklistedCompanies: JSON.parse(user.preferences.blacklistedCompanies),
      } : null,
    });
  } catch (err) { next(err); }
});

// PATCH /api/auth/preferences
router.patch('/preferences', authenticate, async (req, res, next) => {
  try {
    const data = req.body;
    // Stringify array fields for SQLite storage
    const toStore = { ...data };
    ['targetRoles', 'skills', 'targetLocations', 'platforms', 'blacklistedCompanies'].forEach(k => {
      if (Array.isArray(toStore[k])) toStore[k] = JSON.stringify(toStore[k]);
    });

    const prefs = await req.prisma.userPreferences.upsert({
      where: { userId: req.user.id },
      update: toStore,
      create: { userId: req.user.id, ...toStore },
    });
    res.json({ updated: true, preferences: prefs });
  } catch (err) { next(err); }
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, [
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 6 }),
], async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await req.prisma.user.findUnique({ where: { id: req.user.id } });
    if (!await bcrypt.compare(currentPassword, user.passwordHash)) {
      return res.status(400).json({ error: 'Current password incorrect' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await req.prisma.user.update({ where: { id: req.user.id }, data: { passwordHash } });
    res.json({ changed: true });
  } catch (err) { next(err); }
});

module.exports = router;

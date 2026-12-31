const express = require('express');
const bcrypt = require('bcryptjs');
const { requireAuth, requireRole } = require('../middleware/auth');
const { Repository } = require('../store');
const { withClassName } = require('./auth');

const router = express.Router();

async function enrich(user, repo) {
  return withClassName(user, repo);
}

// GET /api/users
router.get('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const users = await repo.listUsers({
      role: req.query.role,
      classId: req.query.classId,
      search: req.query.search,
    });
    res.json({ users: await Promise.all(users.map((u) => enrich(u, repo))) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/users/:id
router.get('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const user = await repo.getUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: await enrich(user, repo) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/users
router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const { name, email, password, role = 'student', classId, rollNumber, subject, phone } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'Name and email are required' });
    if (!['admin', 'teacher', 'student'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (await repo.getUserByEmail(email)) return res.status(409).json({ error: 'Email already in use' });
    if (rollNumber && await repo.getUserByRollNumber(rollNumber)) {
      return res.status(409).json({ error: 'Roll number already in use' });
    }
    if (classId && !(await repo.getClassById(classId))) {
      return res.status(400).json({ error: 'Selected class does not exist' });
    }

    const rawPassword = password || process.env.DEMO_PASSWORD || 'Demo@123';
    const created = await repo.createUser({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      password: await bcrypt.hash(String(rawPassword), 10),
      role,
      classId: classId || null,
      rollNumber: rollNumber ? String(rollNumber).trim().toUpperCase() : null,
      subject: subject || '',
      phone: phone || '',
      avatarColor: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'][Math.floor(Math.random() * 5)],
    });
    res.status(201).json({ user: await enrich(created, repo), temporaryPassword: password ? undefined : rawPassword });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/users/:id
router.put('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const existing = await repo.getUserById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const patch = {};
    const fields = ['name', 'email', 'role', 'classId', 'rollNumber', 'subject', 'phone', 'avatarColor'];
    for (const field of fields) {
      if (req.body[field] !== undefined) patch[field] = req.body[field] || null;
    }
    if (patch.email && patch.email.toLowerCase() !== existing.email) {
      if (await repo.getUserByEmail(patch.email)) return res.status(409).json({ error: 'Email already in use' });
      patch.email = patch.email.toLowerCase();
    }
    if (patch.rollNumber) patch.rollNumber = String(patch.rollNumber).trim().toUpperCase();
    if (patch.role && !['admin', 'teacher', 'student'].includes(patch.role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    if (patch.role && patch.role !== 'admin' && existing.role === 'admin') {
      const admins = await repo.listUsers({ role: 'admin' });
      if (admins.length <= 1) return res.status(400).json({ error: 'Cannot demote the last administrator' });
    }
    if (req.body.password) {
      if (String(req.body.password).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters' });
      }
      patch.password = await bcrypt.hash(String(req.body.password), 10);
    }

    const updated = await repo.updateUser(existing.id, patch);
    if ((patch.role === 'student' || patch.role === 'teacher') && String(existing.id) === String(req.user.id)) {
      // Keep session valid; loadUser reloads role from DB on each request.
    }
    res.json({ user: await enrich(updated, repo) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/users/:id
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const user = await repo.getUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (String(user.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }
    if (user.role === 'admin') {
      const admins = await repo.listUsers({ role: 'admin' });
      if (admins.length <= 1) return res.status(400).json({ error: 'Cannot delete the last administrator' });
    }

    await repo.deleteMessagesBySender(user.id);
    await repo.deleteUser(user.id);
    if (req.app.locals.io) {
      req.app.locals.io.to(`user:${user.id}`).emit('force:logout');
      req.app.locals.io.in(`user:${user.id}`).socketsLeave(`user:${user.id}`);
    }
    res.json({ message: 'User deleted' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

const express = require('express');
const bcrypt = require('bcryptjs');
const { requireAuth } = require('../middleware/auth');
const { Repository } = require('../store');

const router = express.Router();

async function withClassName(user, repo) {
  if (!user) return null;
  const cls = user.classId ? await repo.getClassById(user.classId) : null;
  return { ...Repository.publicUser(user), className: cls ? cls.name : '' };
}

// POST /api/auth/login — accepts email or roll number + password
router.post('/login', async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const identifier = String(req.body.identifier || req.body.email || '').trim();
    const password = String(req.body.password || '');
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Please enter your email or roll number and password' });
    }

    const user = identifier.includes('@')
      ? await repo.getUserByEmail(identifier)
      : await repo.getUserByRollNumber(identifier);

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid credentials. Check your email/roll number and password.' });
    }

    await repo.touchUser(user.id);
    req.session.regenerate(async (err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      req.session.createdAt = Date.now();
      req.session.save(async (saveErr) => {
        if (saveErr) return next(saveErr);
        res.json({ user: await withClassName(user, repo), message: 'Signed in successfully' });
      });
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/register — open only for bootstrapping the very first admin
router.post('/register', async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const users = await repo.listUsers();
    const isFirstAdmin = !users.some((u) => u.role === 'admin');
    if (!isFirstAdmin && req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Only an administrator can create accounts' });
    }

    const { name, email, password, role = 'student', classId, rollNumber, subject, phone } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (!['admin', 'teacher', 'student'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    if (await repo.getUserByEmail(email)) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    if (rollNumber && await repo.getUserByRollNumber(rollNumber)) {
      return res.status(409).json({ error: 'This roll number is already in use' });
    }

    const user = await repo.createUser({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      password: await bcrypt.hash(String(password), 10),
      role,
      classId: classId || null,
      rollNumber: rollNumber ? String(rollNumber).trim().toUpperCase() : null,
      subject: subject ? String(subject).trim() : '',
      phone: phone ? String(phone).trim() : '',
      avatarColor: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'][users.length % 5],
    });

    res.status(201).json({ user: await withClassName(user, repo) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', async (req, res, next) => {
  try {
    const userId = req.session?.userId;
    if (userId && req.app.locals.io) {
      req.app.locals.io.to(`user:${userId}`).emit('force:logout');
    }
    await new Promise((resolve) => req.session.destroy(resolve));
    res.clearCookie('school.sid');
    res.json({ message: 'Signed out' });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    res.json({
      user: req.user ? await withClassName(req.user, repo) : null,
      storeMode: repo.mode,
      aiEnabled: Boolean(process.env.OPENAI_API_KEY),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/lookup?rollNumber=STU-1001
// Admin-site login integration: auto-fetch user record from a roll number.
router.get('/lookup', async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const roll = String(req.query.rollNumber || '').trim();
    if (!roll) return res.status(400).json({ error: 'rollNumber is required' });
    const user = await repo.getUserByRollNumber(roll);
    if (!user) return res.status(404).json({ error: `No user found with roll number "${roll}"` });
    const cls = user.classId ? await repo.getClassById(user.classId) : null;
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        rollNumber: user.rollNumber,
        classId: user.classId,
        className: cls ? cls.name : '',
        subject: user.subject || '',
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/demo-accounts — quick-fill credentials for demo / evaluation
router.get('/demo-accounts', async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const roles = ['admin', 'teacher', 'student'];
    const accounts = [];
    for (const role of roles) {
      const user = (await repo.listUsers({ role })).slice(-1)[0];
      if (user) {
        accounts.push({
          role,
          name: user.name,
          identifier: user.rollNumber || user.email,
          email: user.email,
          rollNumber: user.rollNumber,
        });
      }
    }
    res.json({ accounts, demoPassword: process.env.DEMO_PASSWORD || 'Demo@123' });
  } catch (err) {
    return next(err);
  }
});

module.exports = { router, withClassName };

const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { activeUserIds, clearUser } = require('../state');

const router = express.Router();

// GET /api/admin/active-users — user monitoring
router.get('/active-users', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const users = await repo.listUsers();
    const online = new Set(activeUserIds());
    const result = users
      .map((u) => ({
        ...u,
        online: online.has(String(u.id)),
        isCurrentUser: String(u.id) === String(req.user.id),
      }))
      .sort((a, b) => Number(b.online) - Number(a.online) || new Date(b.lastActive) - new Date(a.lastActive));
    res.json({
      users: result,
      onlineCount: result.filter((u) => u.online).length,
      storeMode: repo.mode,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/users/:id/kick — terminate a user's active session(s)
router.post('/users/:id/kick', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const user = await repo.getUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (String(user.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'You cannot sign out your own session here' });
    }
    await repo.updateUser(user.id, { sessionInvalidatedAt: new Date().toISOString() });
    clearUser(user.id);
    if (req.app.locals.io) {
      req.app.locals.io.to(`user:${user.id}`).emit('force:logout');
      for (const socket of await req.app.locals.io.in(`user:${user.id}`).allSockets()) {
        req.app.locals.io.sockets.sockets.get(socket)?.disconnect(true);
      }
    }
    res.json({ message: `${user.name} has been signed out` });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/stats — live dashboard metrics
router.get('/stats', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const stats = await repo.stats();
    res.json({ ...stats, onlineNow: activeUserIds().length, storeMode: repo.mode });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

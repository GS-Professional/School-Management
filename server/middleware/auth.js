const { Repository } = require('../store');

async function loadUser(req, res, next) {
  try {
    const repo = req.app.locals.repo;
    const userId = req.session && req.session.userId;
    if (!userId) return next();
    const user = await repo.getUserById(userId);
    const createdAt = req.session.createdAt || 0;
    const invalidatedAt = user ? new Date(user.sessionInvalidatedAt || 0).getTime() : 0;
    if (user && invalidatedAt > createdAt) {
      await new Promise((resolve) => req.session.destroy(resolve));
      return next();
    }
    if (user) {
      req.user = Repository.publicUser(user);
      await repo.touchUser(userId);
    } else if (req.session) {
      await new Promise((resolve) => req.session.destroy(resolve));
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to access this resource' });
    }
    return next();
  };
}

module.exports = { loadUser, requireAuth, requireRole };

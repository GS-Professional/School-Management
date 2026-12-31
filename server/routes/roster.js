const express = require('express');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function slim(u) {
  return {
    id: String(u.id),
    name: u.name,
    email: u.email,
    role: u.role,
    subject: u.subject || '',
    classId: u.classId ? String(u.classId) : null,
    rollNumber: u.rollNumber || '',
    phone: u.phone || '',
    avatarColor: u.avatarColor || '#4f46e5',
  };
}

/**
 * GET /api/school/roster
 * The VidyaSetu UI needs a class directory to render its pages. Scope by role:
 * admin/principal + teachers get the whole directory; students only get
 * themselves, their teachers and their classmates.
 */
router.get('/roster', requireAuth, async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const me = req.user;
    const [users, classes] = await Promise.all([repo.listUsers(), repo.listClasses()]);

    let visible;
    if (me.role === 'student') {
      visible = users.filter(
        (u) =>
          String(u.id) === String(me.id) ||
          u.role === 'teacher' ||
          (me.classId && String(u.classId) === String(me.classId))
      );
    } else {
      visible = users;
    }

    res.json({
      me: slim(me),
      users: visible.map(slim),
      classes: classes.map((c) => ({
        id: String(c.id),
        name: c.name,
        grade: c.grade || '',
        description: c.description || '',
        teacherId: c.teacherId ? String(c.teacherId) : null,
        roomId: c.roomId || `class:${c.id}`,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

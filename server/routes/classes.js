const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/classes — all authenticated roles (needed to render class names/groups)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const classes = await repo.listClasses();
    const users = await repo.listUsers();
    const result = classes.map((c) => ({
      ...c,
      teacherName: users.find((u) => String(u.id) === String(c.teacherId))?.name || '',
      studentCount: users.filter((u) => u.role === 'student' && String(u.classId) === String(c.id)).length,
    }));
    res.json({ classes: result });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const cls = await req.app.locals.repo.getClassById(req.params.id);
    if (!cls) return res.status(404).json({ error: 'Class not found' });
    res.json({ class: cls });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Class name is required' });
    if (await repo.getClassByName(name)) return res.status(409).json({ error: 'A class with this name already exists' });
    if (req.body.teacherId) {
      const teacher = await repo.getUserById(req.body.teacherId);
      if (!teacher || teacher.role !== 'teacher') return res.status(400).json({ error: 'Invalid class teacher' });
    }
    const created = await repo.createClass({
      name,
      grade: req.body.grade || '',
      description: req.body.description || '',
      teacherId: req.body.teacherId || null,
      roomId: '',
    });
    // Canonical group room id is `class:<classId>` (see services/chat.js).
    const withRoom = await repo.updateClass(created.id, { roomId: `class:${created.id}` });
    res.status(201).json({ class: withRoom || created });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const existing = await repo.getClassById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Class not found' });
    const patch = {};
    for (const field of ['name', 'grade', 'description', 'teacherId']) {
      if (req.body[field] !== undefined) patch[field] = req.body[field] || null;
    }
    if (patch.name) {
      patch.name = String(patch.name).trim();
      const clash = await repo.getClassByName(patch.name);
      if (clash && String(clash.id) !== String(existing.id)) {
        return res.status(409).json({ error: 'A class with this name already exists' });
      }
      // Keep roomId stable on rename so existing group chat history stays linked.
    }
    const updated = await repo.updateClass(existing.id, patch);
    res.json({ class: updated });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const cls = await repo.getClassById(req.params.id);
    if (!cls) return res.status(404).json({ error: 'Class not found' });
    const users = await repo.listUsers({ classId: cls.id });
    for (const u of users) await repo.updateUser(u.id, { classId: null });
    await repo.deleteClass(cls.id);
    if (req.app.locals.io) req.app.locals.io.in(cls.roomId).socketsLeave(cls.roomId);
    res.json({ message: 'Class deleted and members unassigned' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

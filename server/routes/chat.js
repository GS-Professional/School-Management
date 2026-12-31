const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  privateRoomId,
  classRoomId,
  canPrivateChat,
  canAccessClass,
  serializeMessages,
} = require('../services/chat');
const { isOnline } = require('../state');

const router = express.Router();

function parseRoom(room) {
  const value = String(room || '');
  if (value.startsWith('dm:')) {
    const parts = value.slice(3).split(':');
    return { type: 'private', userIds: parts };
  }
  if (value.startsWith('class:')) {
    return { type: 'group', classId: value.slice(6) };
  }
  return null;
}

async function assertRoomAccess(user, room, repo) {
  const parsed = parseRoom(room);
  if (!parsed) return { ok: false, error: 'Invalid room identifier' };
  if (parsed.type === 'group') {
    const cls = await repo.getClassById(parsed.classId);
    if (!cls) return { ok: false, error: 'Class room not found' };
    if (!(await canAccessClass(user, cls.id, repo))) {
      return { ok: false, error: 'You do not belong to this class' };
    }
    return { ok: true, parsed, roomId: classRoomId(cls.id), cls };
  }
  const [a, b] = parsed.userIds;
  if (!a || !b || !parsed.userIds.includes(String(user.id))) {
    return { ok: false, error: 'You are not a participant of this conversation' };
  }
  const otherId = String(a) === String(user.id) ? b : a;
  const other = await repo.getUserById(otherId);
  if (!other) return { ok: false, error: 'Recipient not found' };
  if (!(await canPrivateChat(user, other, repo))) {
    return { ok: false, error: 'You are not allowed to message this user' };
  }
  return { ok: true, parsed, roomId: privateRoomId(user.id, other.id), other };
}

// GET /api/chat/contacts — people the signed-in user can chat with
router.get('/contacts', requireAuth, async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const user = req.user;
    const users = await repo.listUsers();
    const classes = await repo.listClasses();
    let contacts = [];

    if (user.role === 'admin') {
      contacts = users.filter((u) => String(u.id) !== String(user.id));
    } else if (user.role === 'teacher') {
      const myClasses = classes.filter(
        (c) => String(c.teacherId) === String(user.id) || (user.classId && String(c.id) === String(user.classId))
      );
      const classIds = new Set(myClasses.map((c) => String(c.id)));
      contacts = users.filter(
        (u) => String(u.id) !== String(user.id) && (u.role === 'student' && classIds.has(String(u.classId)) || u.role === 'teacher')
      );
    } else {
      const myClass = user.classId ? classes.find((c) => String(c.id) === String(user.classId)) : null;
      const teacherIds = new Set();
      if (myClass?.teacherId) teacherIds.add(String(myClass.teacherId));
      for (const t of users.filter((u) => u.role === 'teacher' && user.classId && String(u.classId) === String(user.classId))) {
        teacherIds.add(String(t.id));
      }
      contacts = users.filter(
        (u) =>
          String(u.id) !== String(user.id) &&
          (teacherIds.has(String(u.id)) || (u.role === 'student' && user.classId && String(u.classId) === String(user.classId)))
      );
    }

    res.json({
      contacts: contacts.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        email: c.email,
        rollNumber: c.rollNumber,
        subject: c.subject,
        avatarColor: c.avatarColor,
        online: isOnline(c.id),
        roomId: privateRoomId(user.id, c.id),
      })),
      groups: (user.role === 'admin'
        ? classes
        : classes.filter((c) =>
            user.role === 'teacher'
              ? String(c.teacherId) === String(user.id) || (user.classId && String(c.id) === String(user.classId))
              : user.classId && String(c.id) === String(user.classId)
          )
      ).map((c) => ({
        ...c,
        teacherName: users.find((u) => String(u.id) === String(c.teacherId))?.name || '',
        studentCount: users.filter((u) => u.role === 'student' && String(u.classId) === String(c.id)).length,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/chat/messages?room=...
router.get('/messages', requireAuth, async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const access = await assertRoomAccess(req.user, req.query.room, repo);
    if (!access.ok) return res.status(403).json({ error: access.error });
    const messages = await repo.listMessages(access.roomId);
    res.json({ roomId: access.roomId, messages: await serializeMessages(messages, repo) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/chat/messages — REST alternative to the Socket.IO event
router.post('/messages', requireAuth, async (req, res, next) => {
  try {
    const repo = req.app.locals.repo;
    const text = String(req.body.message || '').trim();
    if (!text) return res.status(400).json({ error: 'Message cannot be empty' });
    if (text.length > 4000) return res.status(400).json({ error: 'Message is too long' });

    const access = await assertRoomAccess(req.user, req.body.room, repo);
    if (!access.ok) return res.status(403).json({ error: access.error });

    const message = await repo.createMessage({
      sender: req.user.id,
      receiver: access.parsed.type === 'private' ? access.other.id : null,
      roomId: access.roomId,
      message: text,
      isGroup: access.parsed.type === 'group',
    });
    const [serialized] = await serializeMessages([message], repo);

    if (req.app.locals.io) req.app.locals.io.to(access.roomId).emit('message:new', serialized);
    res.status(201).json({ message: serialized });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

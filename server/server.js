require('dotenv').config();
const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');

const { initStore, Repository } = require('./store');
const { seedDatabase } = require('./seeds/seed');
const { addSocket, removeSocket, isOnline, activeUserIds, clearUser } = require('./state');
const {
  privateRoomId,
  classRoomId,
  canPrivateChat,
  canAccessClass,
  serializeMessages,
} = require('./services/chat');

const PORT = Number(process.env.PORT || 5000);
const CLIENT_URL = process.env.CLIENT_URL || '';

async function createServer() {
  const { repo, connection } = await initStore();
  await seedDatabase(repo);

  const app = express();
  const httpServer = http.createServer(app);
  const allowedOrigins = CLIENT_URL ? CLIENT_URL.split(',').map((s) => s.trim()) : undefined;

  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));
  app.use(cors({ origin: allowedOrigins || true, credentials: true }));
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  const sessionMiddleware = session({
    name: 'school.sid',
    secret: process.env.SESSION_SECRET || 'school-management-dev-secret-change-in-production',
    resave: false,
    saveUninitialized: false,
    store: connection
      ? MongoStore.create({ client: connection.getClient(), dbName: connection.name })
      : new session.MemoryStore(),
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.COOKIE_SECURE === 'true',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  });
  app.use(sessionMiddleware);
  app.locals.repo = repo;

  // ---------------- Socket.IO ----------------
  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins || true, credentials: true },
  });
  app.locals.io = io;
  io.engine.use(sessionMiddleware);

  io.use(async (socket, next) => {
    try {
      const sid = socket.request.session?.userId;
      if (!sid) return next(new Error('unauthorized'));
      const user = await repo.getUserById(sid);
      if (!user) return next(new Error('unauthorized'));
      const invalidatedAt = new Date(user.sessionInvalidatedAt || 0).getTime();
      if (invalidatedAt > (socket.request.session.createdAt || 0)) return next(new Error('session_expired'));
      socket.data.user = Repository.publicUser(user);
      socket.join(`user:${user.id}`);
      if (user.classId) socket.join(`class:${user.classId}`);
      const classes = await repo.listClasses();
      for (const cls of classes) {
        if (cls.teacherId && String(cls.teacherId) === String(user.id)) socket.join(`class:${cls.id}`);
      }
      return next();
    } catch (err) {
      return next(err);
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    addSocket(user.id, socket.id);
    io.emit('presence:update', { onlineIds: activeUserIds() });

    socket.on('private:message', async (payload = {}, ack) => {
      try {
        const receiverId = String(payload.receiverId || '');
        const text = String(payload.message || '').trim();
        if (!text) return ack?.({ error: 'Message cannot be empty' });
        if (text.length > 4000) return ack?.({ error: 'Message is too long' });
        const receiver = await repo.getUserById(receiverId);
        if (!receiver) return ack?.({ error: 'Recipient not found' });
        if (!(await canPrivateChat(user, receiver, repo))) {
          return ack?.({ error: 'You are not allowed to message this user' });
        }
        const roomId = privateRoomId(user.id, receiver.id);
        const msg = await repo.createMessage({
          sender: user.id,
          receiver: receiver.id,
          roomId,
          message: text,
          isGroup: false,
        });
        const [serialized] = await serializeMessages([msg], repo);
        io.to(`user:${user.id}`).to(`user:${receiver.id}`).emit('message:new', serialized);
        io.to(`user:${receiver.id}`).emit('notification', {
          type: 'private',
          from: user.name,
          message: text.slice(0, 80),
          roomId,
        });
        ack?.({ ok: true, message: serialized });
      } catch (err) {
        console.error('[socket] private:message', err);
        ack?.({ error: 'Failed to send message' });
      }
    });

    socket.on('group:message', async (payload = {}, ack) => {
      try {
        const classId = String(payload.classId || '');
        const text = String(payload.message || '').trim();
        if (!text) return ack?.({ error: 'Message cannot be empty' });
        if (text.length > 4000) return ack?.({ error: 'Message is too long' });
        const cls = await repo.getClassById(classId);
        if (!cls) return ack?.({ error: 'Class not found' });
        if (!(await canAccessClass(user, cls.id, repo))) {
          return ack?.({ error: 'You do not belong to this class' });
        }
        const roomId = classRoomId(cls.id);
        const msg = await repo.createMessage({
          sender: user.id,
          receiver: null,
          roomId,
          message: text,
          isGroup: true,
        });
        const [serialized] = await serializeMessages([msg], repo);
        io.to(roomId).emit('message:new', serialized);
        ack?.({ ok: true, message: serialized });
      } catch (err) {
        console.error('[socket] group:message', err);
        ack?.({ error: 'Failed to send message' });
      }
    });

    socket.on('typing', (payload = {}) => {
      const target = payload.roomId ? String(payload.roomId) : `user:${payload.receiverId}`;
      socket.to(target).emit('typing', { userId: user.id, name: user.name, isTyping: Boolean(payload.isTyping) });
    });

    socket.on('disconnect', () => {
      removeSocket(user.id, socket.id);
      io.emit('presence:update', { onlineIds: activeUserIds() });
    });
  });

  // ---------------- HTTP routes ----------------
  const { loadUser, requireAuth } = require('./middleware/auth');
  app.use(loadUser);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', store: repo.mode, online: activeUserIds().length, aiEnabled: Boolean(process.env.OPENAI_API_KEY) });
  });
  app.use('/api/auth', require('./routes/auth').router);
  app.use('/api/school', require('./routes/roster'));
  app.use('/api/users', require('./routes/users'));
  app.use('/api/classes', require('./routes/classes'));
  app.use('/api/images', require('./routes/images'));
  app.use('/api/chat', require('./routes/chat'));
  app.use('/api/ai', require('./routes/ai'));
  app.use('/api/admin', require('./routes/admin'));

  // Serve the built React app when present (single-port production / preview).
  // Vite outputs to client/dist; the old CRA build folder (client/build) is a fallback.
  const distDir = path.join(__dirname, '..', 'client', 'dist');
  const buildDir = fs.existsSync(distDir) ? distDir : path.join(__dirname, '..', 'client', 'build');
  if (fs.existsSync(buildDir)) {
    app.use(express.static(buildDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) return next();
      return res.sendFile(path.join(buildDir, 'index.html'));
    });
  }

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));
  app.use((err, _req, res, _next) => {
    console.error('[error]', err);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Image must be smaller than 2 MB' });
    }
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  return { app, httpServer, io, repo };
}

if (require.main === module) {
  createServer()
    .then(({ httpServer }) => {
      httpServer.listen(PORT, '0.0.0.0', () => {
        console.log(`\n  AI School Management API running on http://0.0.0.0:${PORT}`);
        console.log('  Demo password: Demo@123  |  admin@school.edu / teacher@school.edu / student@school.edu');
      });
    })
    .catch((err) => {
      console.error('[server] Failed to start:', err);
      process.exit(1);
    });
}

module.exports = { createServer, isOnline, clearUser };

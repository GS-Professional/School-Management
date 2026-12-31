# ScholarOS — Full-Stack AI School Management System

A complete MERN-stack school management system with role-based dashboards for **admins, teachers and students**, real-time private & class-group chat (Socket.IO), session authentication (`express-session`), and an **AI Homework Helper** for students.

Built for a resume/portfolio: clean folder structure, dual MongoDB / zero-config demo persistence, automated tests, and production single-port serving.

---

## Features

### 🔐 Authentication & roles
- Session-based login with `express-session` (httpOnly cookie, regenerated on login)
- **Email _or_ roll-number sign-in** — type a roll number (e.g. `STU-1001`) and the login page auto-fetches the student's name, class and role before you even enter the password
- Passwords hashed with `bcryptjs`; roles (`admin` / `teacher` / `student`) are always loaded from the database, never trusted from the client
- Role-protected React routes: `/login`, `/admin`, `/teacher`, `/student`

### 👑 Admin site (`/admin`)
- **User monitoring** — see everyone, who's online right now, last-active dates; sign a user out remotely ("kick") or delete accounts
- **User management** — add / edit / delete students & teachers, assign classes, roll numbers, subjects, phone
- **Class management** — create classes (Class 1, Class 2, …), assign a class teacher; every class automatically gets its own group-chat room
- **Image management** — control the hero/gallery images shown on the main-site login page (URL or file upload, max 2 MB)
- Live stats: students, teachers, classes, messages, online users

### 💬 Real-time chat (Socket.IO)
- **Private 1-to-1 chat**: student ↔ their assigned teacher, classmates, teachers ↔ teachers, admin ↔ anyone (enforced server-side)
- **Class group chat**: one room per class for announcements and discussion
- Presence (online dots), typing indicators, toast notifications, full message history persisted in the database
- Messages: `{ sender, receiver (private only), roomId, message, isGroup, timestamp }`

### 🤖 AI Homework Helper (students)
- `POST /api/ai` — ask any homework question, get step-by-step guidance
- Uses **OpenAI** (`gpt-4o-mini`) when `OPENAI_API_KEY` is set; otherwise a built-in offline tutor solves arithmetic & linear equations and gives structured study guides
- Per-student question history, one-click clear, suggested prompts

### 🎓 Teacher & student dashboards
- Teachers: class overview, student list, private + group chat
- Students: class info, chat with teacher/classmates, AI Homework Helper

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router 6, Bootstrap 5, Lucide icons, socket.io-client |
| Backend | Node.js, Express 4, Socket.IO 4, express-session, connect-mongo |
| Database | MongoDB + Mongoose models — or zero-config local JSON store (demo mode) |
| AI | OpenAI API (optional) with offline fallback tutor |
| Security | bcryptjs password hashing, helmet, CORS, server-side role checks |

---

## Quick start

### Prerequisites
- Node.js 18+ (tested on Node 22)
- (Optional) a MongoDB instance — the app runs fine without one in demo mode

### 1. Install everything
```bash
npm run install:all
```

### 2. (Optional) configure environment
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Demo mode works with an empty `.env`. To use MongoDB, set `MONGODB_URI` in `server/.env`.

### 3. Run in development
```bash
npm run dev          # API on :5000 + React dev server on :3000 (API proxied)
```

### 4. — or run the production build (single port)
```bash
npm run build        # builds client/
npm start            # Express serves API + built React app on :5000
```

### 5. Reseed demo data (optional)
```bash
npm run seed         # add demo users if the store is empty
node server/seeds/seed.js --force   # wipe & reseed (server must be stopped)
```

### Demo accounts (password: `Demo@123`)
| Role | Email | Roll number |
|---|---|---|
| Admin | `admin@school.edu` | `ADM-001` |
| Teacher | `teacher@school.edu` | `TCH-101` |
| Student | `student@school.edu` | `STU-1001` |

On the login page, click a demo-account chip to auto-fill credentials — or just type a roll number to see the auto-fetch feature.

---

## Project structure

```
School-Management/
├── client/                  # React app (Create React App)
│   ├── public/
│   └── src/
│       ├── components/      # Layout, ChatPanel, AiHelper, Avatar
│       ├── contexts/        # AuthContext, SocketContext
│       ├── pages/           # Login, AdminDashboard, TeacherDashboard, StudentDashboard
│       ├── api.js  config.js  App.js  index.js  styles.css
├── server/                  # Express + Socket.IO API
│   ├── config/db.js         # MongoDB connection (with demo fallback)
│   ├── middleware/auth.js   # loadUser (DB-authoritative), requireAuth/Role
│   ├── models/              # Mongoose schemas: User, Class, Message, Image, AiChat
│   ├── routes/              # auth, users, classes, chat, ai, images, admin
│   ├── services/            # chat rules (rooms/permissions), AI tutor
│   ├── seeds/seed.js        # demo data (admin, teachers, students, classes, chats)
│   ├── state.js             # in-memory presence tracking
│   ├── store/               # dual repository: mongoAdapter + memoryAdapter
│   ├── tests/               # node:test suites (AI, repository, chat permissions)
│   └── server.js            # HTTP + Socket.IO server, session sharing
├── package.json             # root scripts (install:all, dev, build, seed, test)
└── README.md
```

## How persistence works
- **With `MONGODB_URI`** → Mongoose models (`server/models/`) + `connect-mongo` session store.
- **Without it** → a JSON-file adapter (`server/.data/store.json`, git-ignored) with the *identical* repository API, so the whole project runs with zero setup. `GET /api/health` reports which mode is active (`"store": "mongodb" | "memory"`).

## API overview
| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/auth/login` | public | Login by email or roll number |
| `GET /api/auth/lookup?rollNumber=` | public | Auto-fetch user details for the login page |
| `GET /api/auth/me` | session | Current user + store/AI status |
| `GET/POST/PUT/DELETE /api/users` | admin | User CRUD |
| `GET/POST/PUT/DELETE /api/classes` | admin writes | Class CRUD |
| `GET /api/chat/contacts`, `GET/POST /api/chat/messages` | member | Contacts & history |
| `POST /api/ai`, `GET/DELETE /api/ai/history` | student | AI Homework Helper |
| `GET /api/admin/active-users`, `POST /api/admin/users/:id/kick`, `GET /api/admin/stats` | admin | Monitoring |
| `GET/POST/PUT/DELETE /api/images` | public read, admin write | Main-site images |
| Socket.IO `private:message`, `group:message`, `typing` | session | Real-time chat |

## Tests
```bash
npm test     # 9 tests: AI tutor, repository/seed, chat permissions
```

## Environment variables (`server/.env`)
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5000` | API port |
| `SESSION_SECRET` | dev secret | **Change in production** |
| `DEMO_PASSWORD` | `Demo@123` | Password for seeded demo accounts |
| `MONGODB_URI` | *(empty = demo mode)* | MongoDB connection string |
| `OPENAI_API_KEY` | *(empty = offline tutor)* | Enables live AI answers |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS |
| `CLIENT_URL` | *(any origin)* | Allowed CORS origin(s), comma-separated |

## Resume talking points
- Full-stack MERN ownership: auth, RBAC, real-time systems, AI integration, clean architecture
- Server-authoritative authorization for chat rooms & admin actions (never trust the client)
- Dual-persistence repository pattern (MongoDB ⇄ local JSON) with one shared API
- Graceful AI degradation: OpenAI when available, deterministic offline tutor otherwise
- Tested core logic (chat permissions, AI solver, repository) with `node:test`

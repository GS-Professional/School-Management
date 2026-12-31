# VidyaSetu — AI School Management System

**VidyaSetu** (*Vidya* = knowledge, *Setu* = bridge) is a full-stack AI school management platform with three role dashboards — **Principal, Teacher and Student** — in one modern app: attendance on a real seating-plan, a timetable that refuses double-bookings, assignments you set / hand in / mark, notices and calendar, real-time chat, and **AI report-card comments streamed sentence-by-sentence, each sentence linked to the mark behind it** — nothing goes home until a teacher reads and approves it.

Built with **React + Vite + Tailwind CSS** on the frontend and **Node.js + Express + MongoDB (Mongoose) + Socket.IO** on the backend.

---

## 🎬 Demo

[![Watch the VidyaSetu demo video](docs/screenshots/07-report-ai-writing.png)](docs/demo-video.mp4)

**▶ [Watch the 68-second demo video](docs/demo-video.mp4)** — recorded from the running app: sign-in → principal dashboard → timetable → teacher attendance → AI report writing → marking → student week → messages → AI homework helper.

### Screenshots (real captures from the running demo)

**Sign-in — email or roll number, one-tap demo accounts**
![VidyaSetu sign-in](docs/screenshots/01-login.png)

**Principal — the whole school live: attendance watch, today's lessons, attention list, subject averages**
![Principal dashboard](docs/screenshots/02-principal-today.png)

**Timetable — add a lesson into a taken class/teacher/room slot and it refuses**
![Timetable](docs/screenshots/03-timetable.png)

**Site images — control what visitors see on the sign-in page**
![Site images](docs/screenshots/04-site-images.png)

**Teacher Today — your next lesson, your classes, who needs attention**
![Teacher today](docs/screenshots/05-teacher-today.png)

**Attendance seating plan — tap a desk: present → late → absent; mark everyone in one tap; drag to change seats**
![Attendance seating plan](docs/screenshots/06-attendance.png)

**Report cards — AI writes the comment live, sentence by sentence; point at a sentence to see its mark light up**
![AI report writing](docs/screenshots/07-report-ai-writing.png)

**…then the teacher approves and signs it**
![Report approved](docs/screenshots/08-report-approved.png)

**Assignments — set work, rings show how much came in**
![Assignments](docs/screenshots/09-assignments.png)

**Marking — read the answer, type a mark, Enter through the class while averages update**
![Marking assignments](docs/screenshots/10-marking.png)

**Student week — the lesson you're in right now, attendance ring, subjects flower, calendar**
![Student week](docs/screenshots/11-student-week.png)

**Student report card — print or save as PDF once approved**
![Student report card](docs/screenshots/12-student-report.png)

**Messages — private chats with your teacher/classmates + every class group, real-time**
![Messages](docs/screenshots/13-messages.png)

**AI Homework Helper — step-by-step answers, solved for real (equations, arithmetic, concepts)**
![AI homework helper](docs/screenshots/14-ai-helper.png)

More captures live in [`docs/screenshots/`](docs/screenshots/).

### Demo accounts — password `Demo@123` for all
| Role | Email | Roll number | Lands in |
|---|---|---|---|
| Principal | `admin@school.edu` | `ADM-001` | Today dashboard |
| Teacher (Maths) | `teacher@school.edu` | `TCH-101` | Class 8B homeroom |
| Student | `student@school.edu` | `STU-1001` | Class 8B |

School data: classes **6A, 6B, 7A, 8B** · 24 students each (96) · 7 subject teachers · full timetable (120 lessons/week).

### 2-minute demo walkthrough
1. **Sign in as Principal** → scan *Today* (in school now, lessons happening now, attention list) → open **Timetable**, try adding a lesson where the room is taken — refused with a message.
2. Sign out → **Teacher** → **Attendance**: tap 2 desks present, 1 late, 1 absent (the yellow panel counts live) → *Mark other 20 present* → *Save attendance*.
3. **Reports** → pick a student → choose a tone → **Write with AI** and watch it stream; hover a sentence to see its mark highlight → edit a word → **Approve**.
4. **Assignments** → open one → type a mark + feedback → *Save marks*.
5. Sign out → **Student** → see your week, open **Report card** (shows your teacher's approved comment), ask the **AI helper** `Solve 3x + 4 = 19`, and message your teacher under **Messages**.

---

## ✨ Feature map

| Area | Principal | Teacher | Student |
|---|---|---|---|
| Dashboard | Whole-school today: attendance, lessons-now, averages, attention rules, term chart | Next lesson hero, my classes + averages, homeroom attention | My week: lesson-now, attendance ring, subjects, calendar |
| Attendance | Any class, any day + seating | Seating plan tap-to-mark, change seats, save | Sees own attendance in week view |
| Timetable | Edit all classes; clash-proof booking | Sees own lessons on Today | Sees own class week |
| Assignments | — | Set work, track hand-ins, mark + feedback | Open, write answer, hand in; see marked feedback |
| Reports | Approve-inspect any class | AI-write (3 tones), edit, approve & sign | View + print approved report |
| People | Add/edit/remove students & teachers (real DB) | My students directory + student profiles | — |
| Notices & calendar | Publish to everyone/teachers/a class; events | Publish to class; calendar events | Read own notices |
| Chat | Private + any group, monitoring/kick | Private with student/classmates, group | Private with teacher/classmates, group |
| AI helper | — | — | Homework Q&A with history |
| Site images | Manage sign-in artwork | — | — |

---

## 🛠 How I built it

### Architecture at a glance
```
Browser (React SPA, Vite build)
   │  fetch /api/*  +  Socket.IO (same origin, session cookie)
   ▼
Express server ── session (express-session) ── routes + services
   │                    │
   │                    ├─ MongoDB/Mongoose ─ MODELS: users, classes, messages, images, aichats
   │                    └─ (no MONGODB_URI?) local JSON store — identical repository API
   ├─ Socket.IO rooms: user:<id>, class:<id>  (presence, typing, notifications)
   └─ OpenAI API (optional) for the homework helper, offline tutor fallback
```

### 1. HTML — the document & semantics
- `client/index.html` — the single HTML shell: `<!doctype html>`, favicon (SVG crest), `<div id="root">` mount point, and one `<script type="module" src="/src/main.jsx">`. Everything else is rendered by React.
- **Semantic landmarks everywhere**: the app frame is an `<aside>` + `<nav>` sidebar and a `<main>` content column; cards are `<section>`/`<article>`; data lives in real `<table>`s (students directory, marking); forms use labelled `<label>`-wrapped inputs (`Field` component); drawers are native `<dialog>` elements animated with CSS.
- **Accessibility baked in**: `aria-label`s on icon buttons and desks, `role="combobox/listbox/option"` on the student finder, `role="status"` toasts, `role="alert"` errors, keyboard support (`/` focuses Find-a-student, ↑/↓+Enter in results, Enter-to-next-student while marking).
- **Print stylesheet** (`@media print`, `@page`) so the student report card prints cleanly as a PDF.

### 2. CSS — Tailwind v4 design system + custom motion
- **Tailwind CSS v4** (`@tailwindcss/vite`) is the utility engine; the theme lives in `client/src/index.css` as CSS-first tokens (`@theme`): ink/sheet/sun/mint/cobalt/rose/sky/amber palette, the `Bricolage Grotesque` display font and `Hanken Grotesk` sans (both `@fontsource-variable` packages bundled at build time — no CDN dependency), plus `La Belle Aurore` used for the teacher's signature on report cards.
- **Dark mode**: `@custom-variant dark` + a `.dark` class on `<html>` (persisted in `localStorage`, toggled with a View Transition). Coloured "paper" panels deliberately keep the light palette in dark mode.
- **Per-subject colour system**: `subjectStyle()` sets a `--s` CSS variable per subject; dots, bars and lesson chips mix from it (`color-mix(in oklab, …)`), so every subject keeps one identity across the app.
- **Motion design** (the part that makes it feel alive): `rise` staggered entrances (CSS `--i` index × 35 ms), `grow` bar wipes, `pop`/`tall` chart animations, `drawer` slide-ins, a route-level `page-in` fade/slide keyed by pathname, chat-bubble `bubble-in`, hover lifts (`hover:-translate-y-1`) and `active:scale-[.98]` button presses — all `prefers-reduced-motion` aware.
- **Responsive**: the slim sidebar collapses to a top bar on mobile; grids reflow (`lg:`/`max-md:`), the seating plan goes 6 → 4 → 3 columns.

### 3. JavaScript (frontend) — React 19 + Vite
- **Stack**: React 19 functional components, Vite 8 (ESM dev server + production build), `react-router` v8 with **per-role route trees** (`App.jsx`: each role gets its own router/layout; the server re-checks every request anyway), TanStack Query for data (`useQuery`/`useMutation`, query keys, invalidation after saves), Lucide icons, `socket.io-client`.
- **Session & toasts** (`lib/session.jsx`): `useMe` treats a 401 as "signed out"; a toast context powers save confirmations; `useSave` wraps mutations with success toasts + cache refresh.
- **The adapter pattern** (`lib/api.js`) — the key architectural decision, same idea as the video: pages call a VidyaSetu-shaped API (`/students`, `/reports/:id`, …). One file translates that to the real Express backend:
  - *Real backend*: auth/session, the role-scoped roster (`/api/school/roster`), student/teacher/class create-edit-delete, chat, AI helper, images.
  - *Generated deterministically*: marks, timetable, assignment submissions and attendance history are derived from each student's id with a seeded RNG (FNV-1a hash + mulberry32), so the same student always has the same marks. Your edits (attendance, seats, marks, comments, notices, lesson bookings) persist in `localStorage`.
  - *Clash-proof booking*: adding a lesson checks class, teacher **and** room for that day+period and returns a 409-style error — the same guarantee a MongoDB unique index gives, enforced in the adapter for the timetable layer.
- **Interactive state machines**: attendance desks cycle `null → present → late → absent` with a live count bar; marking tracks only-changed rows and moves down the list on Enter; the report editor runs a streaming state machine (idle → writing with the active sentence's source subject highlighted → draft → approved) driven by an `AbortController`.
- **AI comment streaming**: `streamComment()` builds sentences from the student's real report data (best subject, weakest subject, attendance counts, unsubmitted assignments — tone-aware), then emits word-by-word `onPiece({from, text})` callbacks, exactly the contract the editor UI consumes to light up marks.

### 4. JavaScript (backend) — Node.js + Express 4 + Socket.IO
- **Bootstrap** (`server/server.js`): load env → init store (MongoDB or demo JSON) → auto-seed if empty → Express middleware (helmet, cors with credentials, JSON body limits) → `express-session` → Socket.IO sharing the **same session middleware** (`io.engine.use(...)`) so sockets are authenticated → routes → serve the built SPA from `client/dist` (single-port production) → central error handler.
- **Routes**: `auth` (login by email/roll, logout, `/me`, roll-number lookup, demo accounts), `roster` (role-scoped directory), `users` + `classes` (admin CRUD with uniqueness checks), `chat` (contacts + history + REST send), `ai` (homework helper + history), `images` (JSON or multipart upload ≤2 MB), `admin` (active-user monitoring, remote sign-out "kick", stats), `health`.
- **Auth middleware**: `loadUser` reloads the user (and role) **from the DB on every request** — roles are never trusted from the client; `requireAuth`/`requireRole` guard each route. Login regenerates the session id; kicking a user sets a DB invalidation timestamp that kills their HTTP sessions and sockets.
- **Chat service** (`services/chat.js`): canonical rooms — private `dm:<idA>:<idB>` (order-independent) and class groups `class:<classId>` — plus the permission rules: student↔assigned-teacher, classmates, teacher↔teacher, admin↔anyone; group access by membership. Presence is tracked in memory (`state.js`) and broadcast on connect/disconnect.
- **AI service** (`services/ai.js`): subject detection → OpenAI Chat Completions (`gpt-4o-mini`, 20 s abort timeout) when `OPENAI_API_KEY` is set; otherwise a **built-in offline tutor** that actually solves arithmetic expressions and simple linear equations step-by-step and gives structured study guides for conceptual questions. Every Q&A is stored per student.

### 5. Database — MongoDB (Mongoose) with a zero-config fallback
- **Models** (`server/models/`): `User` (name, email, bcrypt password `select:false`, role enum, classId ref, rollNumber, subject, phone, lastActive), `Class` (name, grade, teacherId, canonical `roomId`), `Message` (sender, receiver for private, roomId, message, isGroup, timestamp), `Image` (title, url, category hero/banner/gallery), `AiChat` (userId, subject, question, answer, source).
- **Repository pattern** (`server/store/`): routes only talk to one async repository API. With `MONGODB_URI` it uses Mongoose models + `connect-mongo` sessions; without a database it transparently runs on a local JSON file (`server/.data/store.json`, git-ignored) — so the whole project demos with zero setup, and `GET /api/health` reports `"store": "mongodb" | "memory"`.
- **Seed** (`server/seeds/seed.js`): builds the VidyaSetu school — 4 classes, 7 subject teachers, 96 students with unique emails/roll numbers, seeded group-chat messages, images and an AI chat history. Runs automatically on first boot; `npm run seed -- --force` reseeds.

### 6. Real-time — Socket.IO events
| Client → Server | Server → Client |
|---|---|
| `private:message {receiverId, message}` (ack with saved message/error) | `message:new` (serialized, to both users' rooms) |
| `group:message {classId, message}` | `notification` toast for the recipient |
| `typing {roomId, isTyping}` | `presence:update {onlineIds}` on join/leave |
| | `force:logout` when an admin kicks/deletes a user |

### 7. Security checklist
bcryptjs password hashing (cost 10) · httpOnly `sameSite=lax` session cookie (`Secure` behind HTTPS) · session regeneration on login · server-side role checks on every route/socket event · roster and report data scoped per role (students can't fetch other students' reports) · helmet headers · CORS pinned by `CLIENT_URL` in production · upload type/size validation · secrets only in `server/.env`.

### 8. Build & run
```bash
npm run install:all   # install root + server + client
npm run dev           # API :5000 + Vite UI :5174 ( /api and /socket.io proxied, ws included )
npm run build         # Vite production build → client/dist
npm start             # one port: Express serves API + built UI on :5000
npm test              # backend suites (node:test): AI tutor, seed/repository, chat permissions
```
Verified end-to-end with scripted browser/API checks: all three logins (email + roll number), attendance save/load, AI comment streaming + approval, timetable clash refusal (409) and re-booking, assignment hand-in + marking persistence, role-scoped data access.

### Environment (`server/.env` → see `server/.env.example`)
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `5000` | API port |
| `SESSION_SECRET` | dev secret | **Change in production** |
| `DEMO_PASSWORD` | `Demo@123` | Password for seeded demo accounts |
| `MONGODB_URI` | *(empty = demo JSON store)* | MongoDB connection string |
| `OPENAI_API_KEY` | *(empty = offline tutor)* | Live AI answers for the homework helper |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS |
| `CLIENT_URL` | *(any origin)* | Allowed CORS origin(s), comma-separated |

---

## 📁 Project structure
```
client/                     Vite + React 19 + Tailwind 4 (VidyaSetu UI)
  index.html                HTML shell (mounts the SPA)
  src/index.css             Tailwind v4 theme tokens, dark mode, motion keyframes
  src/main.jsx              App entry (QueryClient, toasts, theme init)
  src/App.jsx               Per-role routers (principal / teacher / student)
  src/lib/api.js            ⭐ Adapter: VidyaSetu API ↔ real backend
  src/lib/school.js         Subjects, periods, dates, grades
  src/lib/session.jsx       useMe, toasts, useSave mutations
  src/components/           Layout (sidebar/topbar), Avatar portraits, Scene,
                            Report, DayBoard, Calendar, charts, ui primitives
  src/pages/                Today, TeacherToday, Attendance, Assignments, Marks,
                            Reports, ReportCard, Students, Student, Teachers,
                            Timetable, Notices, MyWeek, MyWork, Messages,
                            AiHelper, Images, Login
server/                     Node + Express 4 + Socket.IO API
  server.js                 HTTP + Socket.IO server, session sharing, static SPA
  routes/                   auth, roster, users, classes, chat, ai, images, admin
  middleware/auth.js        DB-authoritative loadUser, role guards
  services/                 chat rooms/permissions, AI tutor (OpenAI + fallback)
  models/                   Mongoose schemas (User, Class, Message, Image, AiChat)
  store/                    Repository: MongoDB adapter ⇄ local JSON adapter
  seeds/seed.js             VidyaSetu demo school (104 users)
  state.js                  In-memory presence tracking
  tests/                    node:test suites
docs/
  demo-video.mp4            68-second product demo (from the running app)
  screenshots/              Real captures of every screen
```

## 🙏 Credits & honesty notes
- The finished-UI kit is adapted from the **free starter published for the video** *"Build a Full-Stack AI School Management System"* by **Time To Program** (`time-to-program/ai-school-management-ui-boilerplate-code`), rebranded and re-themed as **VidyaSetu**, with all backend, chat, AI-helper and admin features built for this repository. The sample-data layer of the starter is replaced by the adapter in `src/lib/api.js`.
- In the original video the report comments are generated with Gemini; here the equivalent flow runs on the built-in comment engine (deterministic, from real marks) and the homework helper uses OpenAI when a key is provided, with an offline tutor fallback — same UX contract (`streamComment` word-by-word with source highlighting).
- Marks/timetable/attendance-history are generated deterministically from the seeded roster (stable per student); edits persist in your browser. People, classes, chat, images and AI history persist in the database (MongoDB, or the demo JSON store).

## 🚀 Resume talking points
- End-to-end MERN ownership: auth/RBAC, domain rules (timetable clash refusal, seating-plan attendance state machine, report approval workflow), real-time systems, AI streaming UX
- Server-authoritative authorization everywhere — roster scoping, chat-room permissions, admin kick — never trusting client-supplied roles or ids
- Dual-persistence repository pattern (MongoDB ⇄ zero-config JSON) behind one API, so the project runs anywhere instantly
- Graceful AI degradation: live model when keyed, deterministic offline tutor otherwise
- Product-grade UI: design-token theming, dark mode, motion design, responsive + print styles — screenshots and a demo video in this repo prove it

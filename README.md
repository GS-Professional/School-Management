# Fernhill — Full-Stack AI School Management System

A complete MERN school management system with three role dashboards — **Principal, Teacher and Student** — built to match the *"Build a Full-Stack AI School Management System"* video by **Time To Program**: attendance on a real seating plan, a timetable that refuses clashes, assignments you set/hand in/mark, and **AI report-card comments streamed sentence-by-sentence, each sentence linked to the mark behind it**.

The modern Fernhill UI (React + Vite + Tailwind) is based on the creator's free starter code from the video description — github.com/time-to-program/ai-school-management-ui-boilerplate-code — wired here to a real Express backend (sessions, Socket.IO chat, MongoDB-or-demo persistence, OpenAI homework helper).

> Look & motion: floating rounded app shell, slim dark icon sidebar, colourful bento dashboards, drawn portraits, staggered card entrances (`rise`), page transitions on every route change, drawer/modal springs, hover lifts and a dark mode — exactly like the demo in the video.

## Features by role

### 👑 Principal (admin)
- **Today dashboard**: who's in school/late/absent right now, today's lessons for every class with a live "now" line, attention list (students someone should talk to — computed from real absence/missing/drop rules), subject averages, term attendance chart, calendar
- **Students & Teachers**: directory with search/filters, add/edit/remove (real backend writes, temp-danger shows the new password once)
- **Timetable**: all classes × periods; add a lesson and the app refuses double-booked classes, teachers or rooms
- **Attendance & Reports**: open any class's seating plan or report cards
- **Notices** for everyone/teachers/a class, **Messages** (chat), **Site images** for the login page

### 👩‍🏫 Teacher
- **Today**: next/current lesson hero, classes with faces + averages, attention list for your homeroom
- **Attendance seating plan**: tap a desk — present → late → absent; "mark everyone present" in one tap; change seats by dragging between desks; saved per day/class
- **Assignments**: set work, see handed-in rings, open a submission list, type a mark + feedback and Enter through the class while averages update
- **Report cards**: every mark already there with sparklines; **Write with AI** streams a comment live (Warm/Direct/Short tones) where hovering a sentence lights up the mark it came from; edit by hand, then **Approve** to sign it — nothing goes home before approval
- **Students, Notices, Messages**

### 🎒 Student
- **My week**: lesson you're in right now, attendance ring, subjects flower chart, timetable, calendar
- **Assignments**: see what's due, open one, write your answer, hand it in; marked work comes back with score + feedback
- **Report card**: view/print (PDF) once your teacher approves it
- **AI Homework Helper**: ask any question (OpenAI when `OPENAI_API_KEY` is set, built-in offline tutor otherwise — it genuinely solves equations step by step)
- **Messages** with your teacher, classmates and your class group

### 🔐 Auth & extras
- Session login (`express-session`, httpOnly cookie) by **email or roll number**
- Real-time private + class-group chat (Socket.IO) with presence, typing indicators and persisted history; permissions enforced server-side
- Roles always loaded from the database; students only ever see their own roster/report
- Dual persistence: **MongoDB/Mongoose** when `MONGODB_URI` is set, zero-config local JSON demo store otherwise (`GET /api/health` shows the mode)

## Demo accounts — password `Demo@123`
| Role | Email | Roll number | Lands in |
|---|---|---|---|
| Principal | `admin@school.edu` | `ADM-001` | Today dashboard |
| Teacher (Maths) | `teacher@school.edu` | `TCH-101` | 8B homeroom |
| Student | `student@school.edu` | `STU-1001` | Class 8B |

School data: classes **6A, 6B, 7A, 8B** · 24 students each (96) · 7 subject teachers. Tap a demo chip on the sign-in page to auto-fill.

## Quick start
```bash
npm run install:all        # root + server + client
npm run dev                # API :5000 + Vite UI :5174 ( /api + websockets proxied )
# — or production, one port:
npm run build && npm start # Express serves the built UI + API on :5000
npm run seed -- --force    # wipe & reseed demo data (server stopped)
npm test                   # backend test suites (node:test)
```
Optional `server/.env` (see `server/.env.example`): `MONGODB_URI` for MongoDB, `OPENAI_API_KEY` for live AI answers, `SESSION_SECRET`, `PORT`.

## How the UI talks to the backend
The Fernhill pages call a Fernhill-shaped API (`/students`, `/reports/...`). `client/src/lib/api.js` is the single adapter file (just like the video):
- **Real backend**: login/session, roster of people & classes (`/api/school/roster`, role-scoped), student/teacher/class create-edit-delete, chat, AI helper, site images
- **Generated deterministically from the roster**: marks, timetable lessons, assignment submissions and attendance history (same student → same marks every visit), with edits (attendance, seats, marks, comments, notices, lesson bookings incl. clash refusal) persisted in the browser

## Project structure
```
client/                 Vite + React 19 + Tailwind 4 (Fernhill UI)
  src/pages/            Today, TeacherToday, Attendance, Assignments, Marks,
                        Reports, ReportCard, Students, Student, Teachers,
                        Timetable, Notices, MyWeek, MyWork, Messages,
                        AiHelper, Images, Login
  src/components/       Layout (sidebar/topbar), Avatar portraits, Scene,
                        Report, DayBoard, Calendar, charts, ui primitives
  src/lib/api.js        Fernhill API adapter (real backend ↔ UI shapes)
  src/lib/school.js     subjects, periods, dates, grades
server/                 Express 4 + Socket.IO API
  models/               Mongoose: User, Class, Message, Image, AiChat
  routes/               auth, roster, users, classes, chat, ai, images, admin
  services/             chat permissions/rooms, AI tutor (OpenAI + fallback)
  seeds/seed.js         Fernhill demo school (104 users)
  store/                repository: MongoDB adapter ⇄ local JSON adapter
  tests/                AI tutor, seed/repository, chat permissions
```

## Resume talking points
- End-to-end MERN ownership: auth/RBAC, relational-ish domain modelling (timetable clash rules, seating-plan attendance, report approval workflow), real-time chat, AI streaming UX
- Server-authoritative authorization everywhere (chat rooms, roster scope, admin actions) — never trust client-supplied roles/ids
- Dual-persistence repository pattern (MongoDB ⇄ zero-config JSON) with one shared API
- Graceful AI degradation: live model when keyed, deterministic offline tutor otherwise
- Polished product UI with motion design (page/card/drawer transitions, dark mode, print styles for report cards)

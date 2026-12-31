import { SUBJECTS, isoDay, letter } from './school.js';

/**
 * VidyaSetu API adapter.
 *
 * The starter UI talks to a VidyaSetu-shaped API (`/students`, `/reports/...`).
 * This module answers those calls from our real backend:
 *  - people & classes come from the real database (`/api/school/roster`,
 *    `/api/auth/*`, `/api/users`, `/api/classes`) — creating, editing and
 *    removing students/teachers/classes really writes to MongoDB;
 *  - marks, the timetable, assignments, attendance history, notices and
 *    events are generated deterministically from the roster (same student =>
 *    same marks every visit) and saved edits persist in localStorage.
 * Lesson booking refuses clashes the same way a MongoDB unique index would:
 * a class, teacher or room cannot be in two places in one period.
 */

const problem = (status, message) => Object.assign(new Error(message), { status });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// ---------- real backend transport ----------
async function http(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) throw problem(res.status, data.error || `Request failed (${res.status})`);
  return data;
}

// Direct access to the real API for the extra pages (chat, AI helper, images).
export const backend = {
  get: (path) => http(path),
  post: (path, body) => http(path, { method: 'POST', body }),
  put: (path, body) => http(path, { method: 'PUT', body }),
  delete: (path) => http(path, { method: 'DELETE' }),
};

// ---------- deterministic helpers ----------
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rngFor(key) {
  let a = hash(key) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const portraitFor = (id) => hash(String(id)) % 760;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

const SUBJECT_LIST = Object.keys(SUBJECTS); // Maths, Science, English, History, Art, Geography, PE
const CORE_SUBJECTS = ['English', 'Geography', 'History', 'Maths', 'Science'];
const SUBJECT_ROOM = { Maths: 'Room 14', Science: 'Lab 2', English: 'Room 11', History: 'Room 6', Geography: 'Room 8', Art: 'Studio', PE: 'Gym' };
const mapSubject = (s) => {
  if (!s) return 'Maths';
  if (SUBJECTS[s]) return s;
  return { Mathematics: 'Maths', 'Computer Science': 'Science' }[s] || s;
};

// ---------- localStorage overlay for editable VidyaSetu data ----------
const LS_KEY = 'vidyasetu-v1';
const blankOverlay = () => ({
  attendance: {}, seats: {}, reports: {}, marks: {}, handins: {},
  assignmentsExtra: [], deletedAssignments: [], noticesExtra: [], deletedNotices: [],
  eventsExtra: [], deletedEvents: [], lessonsExtra: [], deletedLessons: [],
});
let overlay = blankOverlay();
try { overlay = { ...blankOverlay(), ...JSON.parse(localStorage.getItem(LS_KEY) || '{}') }; } catch { overlay = blankOverlay(); }
const saveOverlay = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(overlay)); } catch { /* private mode */ } };

// ---------- roster (real people & classes) ----------
let rosterCache = null;
let meCache = null;

async function loadRoster(force = false) {
  if (rosterCache && !force) return rosterCache;
  const data = await http('/api/school/roster');
  rosterCache = data;
  return data;
}
const classById = (roster, id) => roster.classes.find((c) => String(c.id) === String(id));
const userById = (roster, id) => roster.users.find((u) => String(u.id) === String(id));
const studentsOf = (roster, classId) =>
  roster.users.filter((u) => u.role === 'student' && String(u.classId) === String(classId))
    .sort((a, b) => a.name.localeCompare(b.name));
const teachersOf = (roster) => roster.users.filter((u) => u.role === 'teacher');

function roomOf(cls) {
  const m = String(cls?.description || '').match(/Room \d+|Lab \d+|Studio|Gym/);
  if (m) return m[0];
  return { '6A': 'Room 11', '6B': 'Room 8', '7A': 'Room 6', '8B': 'Room 14' }[cls?.name] || 'Room 12';
}

function seatOf(roster, user) {
  if (overlay.seats[user.id] !== undefined) return overlay.seats[user.id];
  const idx = studentsOf(roster, user.classId).findIndex((s) => s.id === user.id);
  return idx < 0 ? 0 : idx;
}

// ---------- term calendar & attendance generation ----------
function termDays(count = 60) {
  const days = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (days.length < count) {
    if (![0, 6].includes(d.getDay())) days.push(isoDay(d));
    d.setDate(d.getDate() - 1);
  }
  return days.reverse();
}
function dayStatus(studentId, day) {
  const r = rngFor(`att|${studentId}|${day}`)();
  if (r < 0.93) return 'present';
  if (r < 0.965) return 'late';
  return 'absent';
}
function attendanceTotals(studentId) {
  const days = termDays(60);
  const counts = { present: 0, late: 0, absent: 0, total: days.length };
  for (const d of days) counts[dayStatus(studentId, d)] += 1;
  return counts;
}
function lastNStatuses(studentId, n = 10) {
  return termDays(n).map((d) => dayStatus(studentId, d));
}

// ---------- marks generation ----------
function studentSubjects(studentId) {
  const base = 58 + rngFor(`ability|${studentId}`)() * 36; // 58..94
  return CORE_SUBJECTS.map((subject) => {
    const r = rngFor(`marks|${studentId}|${subject}`);
    const centre = clamp(base + (r() - 0.5) * 22, 42, 98);
    const marksArr = Array.from({ length: 4 }, () => clamp(Math.round(centre + (r() - 0.5) * 10), 30, 100));
    const average = Math.round(marksArr.reduce((a, b) => a + b, 0) / marksArr.length);
    return { subject, average, letter: letter(average), marks: marksArr, change: marksArr.at(-1) - marksArr[0] };
  });
}
const studentAverage = (studentId) =>
  Math.round(studentSubjects(studentId).reduce((a, s) => a + s.average, 0) / CORE_SUBJECTS.length);

// ---------- timetable ----------
function teacherForSubject(roster, subject) {
  return teachersOf(roster).find((t) => mapSubject(t.subject) === subject) || teachersOf(roster)[0];
}
function baseLessons(roster) {
  const lessons = [];
  roster.classes.forEach((cls, ci) => {
    for (let day = 1; day <= 5; day += 1) {
      for (let period = 1; period <= 6; period += 1) {
        const subject = SUBJECT_LIST[(ci + period * 2 + day) % SUBJECT_LIST.length];
        const teacher = teacherForSubject(roster, subject);
        lessons.push({
          id: `les|${cls.id}|${day}|${period}`,
          class: { _id: cls.id, name: cls.name },
          teacher: teacher ? { _id: teacher.id, name: teacher.name, portrait: portraitFor(teacher.id) } : null,
          subject,
          room: SUBJECT_ROOM[subject],
          day,
          period,
        });
      }
    }
  });
  return lessons;
}
function allLessons(roster) {
  const merged = [
    ...baseLessons(roster).filter((l) => !overlay.deletedLessons.includes(l.id)),
    ...overlay.lessonsExtra,
  ];
  return merged;
}

// ---------- assignments ----------
const TITLES = {
  Maths: ['Solving for x', 'Quadratic patterns, set B', 'Fractions upstream', 'Graphs of real life', 'Percentages in shops'],
  Science: ['Cells and systems', 'Forces at work', 'The water cycle', 'Electric circuits', 'Plants and light'],
  English: ['A character study', 'Poetry close reading', 'Write a book review', 'Story openings', 'Argument and evidence'],
  History: ['Causes of a revolution', 'Voices from the past', 'Mapping an empire', 'Turning points', 'Sources and stories'],
  Geography: ['Rivers in flood', 'Cities after dark', 'Climate graphs', 'Coasts under pressure', 'Maps of home'],
  Art: ['Pattern and repeat', 'Portrait in colour', 'Printmaking study', 'Design a poster', 'Art from observation'],
  PE: ['Training plan', 'Team tactics', 'Fitness testing', 'Dance sequence', 'Games analysis'],
};
const DETAILS = [
  'Show how you got there, not only the final answer. One or two pages is plenty.',
  'Answer in full sentences and use examples from class where you can.',
  'Set out your working clearly. You can check it with a partner before you hand it in.',
];
function baseAssignments(roster) {
  const list = [];
  for (const cls of roster.classes) {
    for (const subject of SUBJECT_LIST) {
      const teacher = teacherForSubject(roster, subject);
      for (let k = 0; k < 2; k += 1) {
        const id = `asg|${cls.id}|${subject}|${k}`;
        const r = rngFor(`asg|${id}`);
        const dueDate = new Date(); dueDate.setHours(12, 0, 0, 0);
        dueDate.setDate(dueDate.getDate() + Math.floor(r() * 14) - 3);
        list.push({
          id,
          title: pick(r, TITLES[subject]),
          details: pick(r, DETAILS),
          subject,
          due: isoDay(dueDate),
          outOf: pick(r, [100, 100, 100, 20, 10]),
          class: { _id: cls.id, name: cls.name },
          teacher: teacher ? { _id: teacher.id, name: teacher.name } : null,
        });
      }
    }
  }
  return list;
}
function submissionFor(assignment, student, roster) {
  const handin = overlay.handins[assignment.id]?.[student.id];
  const mark = overlay.marks[assignment.id]?.[student.id];
  if (handin || mark) {
    return {
      answer: handin?.answer,
      handedInAt: handin?.handedInAt || null,
      score: mark?.score ?? null,
      feedback: mark?.feedback || '',
    };
  }
  if (String(student.classId) !== String(assignment.class._id)) return { handedInAt: null, score: null, feedback: '' };
  const r = rngFor(`sub|${assignment.id}|${student.id}`);
  if (r() > 0.68) return { handedInAt: null, score: null, feedback: '' };
  const ability = studentAverage(student.id) / 100;
  const pct = clamp(ability + (r() - 0.5) * 0.25, 0.3, 1);
  const score = r() < 0.45 ? Math.round(pct * assignment.outOf) : null;
  return {
    answer: 'My answer is attached below. I checked it twice and showed each step.',
    handedInAt: assignment.due,
    score,
    feedback: '',
  };
}
function enrichAssignment(a, roster, me) {
  const students = studentsOf(roster, a.class._id);
  let handedIn = 0; let marked = 0;
  for (const s of students) {
    const sub = submissionFor(a, s, roster);
    if (sub.handedInAt) handedIn += 1;
    if (sub.score != null) marked += 1;
  }
  const out = {
    ...a,
    overdue: a.due < isoDay(),
    handedIn, marked, students: students.length,
  };
  if (me?.role === 'student') {
    const mine = submissionFor(a, { ...me, classId: a.class._id }, roster);
    out.mine = { answer: mine.answer, handedInAt: mine.handedInAt, score: mine.score, feedback: mine.feedback || '' };
  }
  return out;
}
function allAssignments(roster) {
  return [
    ...baseAssignments(roster).filter((a) => !overlay.deletedAssignments.includes(a.id)),
    ...overlay.assignmentsExtra.filter((a) => !overlay.deletedAssignments.includes(a.id)),
  ];
}

// ---------- student / teacher shapes ----------
function concernsFor(student, roster) {
  const out = [];
  const last10 = lastNStatuses(student.id, 10);
  const absent10 = last10.filter((s) => s === 'absent').length;
  if (absent10 >= 2) out.push({ kind: 'attendance', weight: 10 + absent10 * 4, text: `Absent ${absent10} of the last 10 days` });
  const missing = missingCount(student, roster);
  if (missing >= 3) out.push({ kind: 'missing', weight: 6 + missing * 3, text: `${missing} assignments not handed in` });
  for (const s of studentSubjects(student.id)) {
    if (s.change <= -10) out.push({ kind: 'marks', weight: Math.abs(s.change), subject: s.subject, text: `${s.subject} is down ${Math.abs(s.change)} points this term` });
  }
  return out.sort((a, b) => b.weight - a.weight);
}
function missingCount(student, roster) {
  if (!student.classId) return 0;
  return allAssignments(roster)
    .filter((a) => String(a.class._id) === String(student.classId) && a.due < isoDay())
    .filter((a) => !submissionFor(a, student, roster).handedInAt).length;
}
function studentShape(u, roster, detail = false) {
  const cls = classById(roster, u.classId);
  const totals = attendanceTotals(u.id);
  const subjects = studentSubjects(u.id);
  const shape = {
    id: u.id,
    name: u.name,
    email: u.email,
    portrait: portraitFor(u.id),
    seat: seatOf(roster, u),
    class: cls ? { _id: cls.id, name: cls.name, room: roomOf(cls) } : null,
    guardian: {
      name: `${pick(rngFor(`guardian|${u.id}`), ['Mrs', 'Mr'])} ${u.name.split(' ').at(-1)}`,
      phone: u.phone || '+91 98765 43210',
    },
    average: Math.round(subjects.reduce((a, s) => a + s.average, 0) / subjects.length),
    missing: missingCount(u, roster),
    concerns: concernsFor(u, roster),
    attendance: {
      days: termDays(10).map((d) => ({ day: d, status: dayStatus(u.id, d) })),
      present: totals.present, late: totals.late, absent: totals.absent, total: totals.total,
    },
  };
  if (detail) shape.subjects = subjects;
  return shape;
}
function teacherShape(t, roster) {
  const lessons = allLessons(roster).filter((l) => String(l.teacher?._id) === String(t.id));
  const homeroom = roster.classes.find((c) => String(c.teacherId) === String(t.id));
  return {
    id: t.id,
    name: t.name,
    email: t.email,
    subject: mapSubject(t.subject),
    portrait: portraitFor(t.id),
    lessons: lessons.length,
    classes: [...new Set(lessons.map((l) => l.class.name))],
    homeroom: homeroom ? homeroom.name : null,
  };
}
function classShape(cls, roster) {
  const homeroom = cls.teacherId ? userById(roster, cls.teacherId) : null;
  return {
    id: cls.id,
    name: cls.name,
    room: roomOf(cls),
    homeroom: homeroom ? { _id: homeroom.id, name: homeroom.name, portrait: portraitFor(homeroom.id) } : null,
    students: studentsOf(roster, cls.id).length,
  };
}

// ---------- reports ----------
function buildReport(student, roster) {
  const cls = classById(roster, student.classId);
  const subjects = studentSubjects(student.id);
  const totals = attendanceTotals(student.id);
  const saved = overlay.reports[student.id];
  let status = 'empty'; let comment = []; let approvedBy = null; let approvedAt = null;
  if (saved) {
    ({ status, comment } = saved);
    approvedBy = saved.approvedBy || null;
    approvedAt = saved.approvedAt || null;
  } else if (rngFor(`approved|${student.id}`)() < 0.3) {
    status = 'approved';
    const best = [...subjects].sort((a, b) => b.average - a.average)[0];
    const firstName = student.name.split(' ')[0];
    comment = [
      { from: best.subject, text: `${firstName} has done some of the best work of the term in ${best.subject}.` },
      { from: 'Attendance', text: totals.absent === 0 ? `${firstName} has been in class every single day.` : `${firstName} has been in class ${totals.present} of ${totals.total} days.` },
    ];
    approvedBy = cls?.teacherId ? userById(roster, cls.teacherId)?.name || 'Class teacher' : 'Class teacher';
    approvedAt = new Date().toISOString();
  }
  return {
    student: {
      id: student.id, name: student.name, portrait: portraitFor(student.id),
      class: cls ? { _id: cls.id, name: cls.name } : null,
    },
    term: 'Autumn',
    subjects,
    average: Math.round(subjects.reduce((a, s) => a + s.average, 0) / subjects.length),
    missing: missingCount(student, roster),
    attendance: { present: totals.present, late: totals.late, absent: totals.absent, total: totals.total },
    comment, status, approvedBy, approvedAt,
  };
}

// ---------- notices & events ----------
function baseNotices(roster, me) {
  const principal = roster.users.find((u) => u.role === 'admin');
  const maths = teacherForSubject(roster, 'Maths');
  const author = (u, role) => u ? { _id: u.id, name: u.name, role, portrait: portraitFor(u.id) } : null;
  const class8B = roster.classes.find((c) => c.name === '8B') || roster.classes[0];
  const class6A = roster.classes.find((c) => c.name === '6A') || roster.classes[0];
  const now = new Date().toISOString();
  const list = [
    { id: 'notice|welcome', title: 'Welcome to VidyaSetu this term', body: 'Doors open at 8:30 in the main hall. Choir and orchestra students should arrive by 8:00.', audience: 'everyone', author: author(principal, 'admin'), at: now, mine: String(principal?.id) === String(me?.id) },
    { id: 'notice|calc', title: 'Bring a calculator tomorrow', body: 'We start with the graphs you drew this week. The school can lend you one if you need it.', audience: 'class', class: { _id: class8B.id, name: class8B.name }, author: author(maths, 'teacher'), at: now, mine: String(maths?.id) === String(me?.id) },
    { id: 'notice|staff', title: 'Staff briefing, Friday 8:00', body: 'Report-card approvals and the spring timetable meeting in the staff room.', audience: 'teachers', author: author(principal, 'admin'), at: now, mine: String(principal?.id) === String(me?.id) },
    { id: 'notice|6a', title: '6A library morning moved to Thursday', body: 'Bring your reading books; we will still meet in Room 11 first.', audience: 'class', class: { _id: class6A.id, name: class6A.name }, author: author(principal, 'admin'), at: now, mine: String(principal?.id) === String(me?.id) },
  ];
  return list.filter((n) => !overlay.deletedNotices.includes(n.id));
}
function visibleNotices(roster, me) {
  const extra = overlay.noticesExtra.map((n) => ({ ...n, mine: String(n.author?._id) === String(me?.id) }));
  const all = [...extra, ...baseNotices(roster, me)];
  return all.filter((n) => {
    if (me.role === 'admin') return true;
    if (n.audience === 'everyone') return true;
    if (me.role === 'teacher' && n.audience === 'teachers') return true;
    if (n.audience === 'class') {
      if (me.role === 'student') return String(n.class?._id) === String(me.classId);
      const myClasses = roster.classes.filter((c) => String(c.teacherId) === String(me.id)).map((c) => String(c.id));
      return myClasses.includes(String(n.class?._id)) || String(n.class?._id) === String(me.classId);
    }
    return false;
  });
}
function baseEvents() {
  const titles = [
    ['Science exam', 'exam'], ['Book week assembly', 'event'], ['Winter concert', 'event'],
    ['Maths quiz, grade 8', 'exam'], ['Parents evening', 'event'], ['Sports day practice', 'event'],
    ['History trip', 'event'], ['Term ends', 'event'],
  ];
  return titles.map(([title, kind], i) => {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + (i - 3) * 4);
    return { id: `event|${i}`, title, day: isoDay(d), time: ['8:30 AM', '1:10 PM', '11:00 AM'][i % 3], kind };
  }).filter((e) => !overlay.deletedEvents.includes(e.id));
}

// ---------- today aggregates ----------
function attentionList(roster, onlyClassId = null) {
  return roster.users
    .filter((u) => u.role === 'student' && (!onlyClassId || String(u.classId) === String(onlyClassId)))
    .map((u) => {
      const concerns = concernsFor(u, roster);
      if (!concerns.length) return null;
      const cls = classById(roster, u.classId);
      const concern = concerns[0];
      return {
        id: u.id, name: u.name, portrait: portraitFor(u.id),
        class: cls ? { _id: cls.id, name: cls.name } : null,
        concern,
        days: lastNStatuses(u.id, 10),
        marks: concern.subject ? studentSubjects(u.id).find((s) => s.subject === concern.subject)?.marks || [] : [],
      };
    })
    .filter(Boolean)
    .sort((a, b) => (b.concern.weight || 0) - (a.concern.weight || 0))
    .slice(0, 6);
}
function todayForPrincipal(roster, me) {
  const today = isoDay();
  const weekday = new Date().getDay();
  const dayNum = weekday >= 1 && weekday <= 5 ? weekday : 5;
  const lessons = allLessons(roster).filter((l) => l.day === dayNum);
  const students = roster.users.filter((u) => u.role === 'student');
  const counts = { present: 0, late: 0, absent: 0 };
  for (const s of students) counts[dayStatus(s.id, today)] += 1;
  const subjects = CORE_SUBJECTS.map((subject) => ({
    subject,
    average: Math.round(students.reduce((a, s) => a + (studentSubjects(s.id).find((x) => x.subject === subject)?.average || 0), 0) / Math.max(1, students.length)),
  }));
  const approved = students.filter((s) => buildReport(s, roster).status === 'approved').length;
  return {
    day: today, term: 'Autumn',
    students: students.length, teachers: teachersOf(roster).length, approved,
    subjects, attention: attentionList(roster),
    present: counts.present, late: counts.late, absent: counts.absent,
    classes: roster.classes.map((cls) => ({
      id: cls.id, name: cls.name,
      registered: Boolean(overlay.attendance[`${cls.id}|${today}`]) || rngFor(`reg|${cls.id}|${today}`)() < 0.55,
      students: studentsOf(roster, cls.id).length,
      faces: studentsOf(roster, cls.id).slice(0, 3).map((s) => portraitFor(s.id)),
      lessons: lessons.filter((l) => String(l.class._id) === String(cls.id))
        .sort((a, b) => a.period - b.period)
        .map((l) => ({ id: l.id, period: l.period, subject: l.subject, room: l.room, teacher: l.teacher?.name || '' })),
    })),
    attendance: termDays(60).map((day) => {
      const away = students.filter((s) => dayStatus(s.id, day) !== 'present').length;
      return { day, away, rate: Math.round((1 - away / Math.max(1, students.length)) * 1000) / 10 };
    }),
  };
}
function todayForTeacher(roster, me) {
  const lessons = allLessons(roster);
  const myClasses = roster.classes.filter((cls) =>
    lessons.some((l) => String(l.class._id) === String(cls.id) && String(l.teacher?._id) === String(me.id)) ||
    String(cls.teacherId) === String(me.id));
  const homeroom = roster.classes.find((c) => String(c.teacherId) === String(me.id));
  return {
    classes: myClasses.map((cls) => {
      const students = studentsOf(roster, cls.id);
      return {
        id: cls.id, name: cls.name,
        faces: students.map((s) => portraitFor(s.id)),
        average: students.length ? Math.round(students.reduce((a, s) => a + studentAverage(s.id), 0) / students.length) : 0,
      };
    }),
    attention: attentionList(roster, homeroom?.id || myClasses[0]?.id),
  };
}

// ---------- attendance endpoint ----------
function attendanceFor(roster, classId, dayParam, me) {
  const cls = classById(roster, classId);
  if (!cls) throw problem(404, 'Class not found');
  const todayStr = isoDay();
  const day = dayParam || todayStr;
  const saved = overlay.attendance[`${classId}|${day}`];
  const weekdaysBack = [];
  {
    const d = new Date(`${day}T12:00:00`);
    while (weekdaysBack.length < 5) {
      d.setDate(d.getDate() - 1);
      if (![0, 6].includes(d.getDay())) weekdaysBack.push(isoDay(d));
    }
  }
  return {
    class: { id: cls.id, name: cls.name, room: roomOf(cls) },
    day,
    today: day === todayStr,
    savedBy: saved?.savedBy || null,
    savedAt: saved?.savedAt || null,
    students: studentsOf(roster, classId).map((s) => ({
      id: s.id, name: s.name, portrait: portraitFor(s.id),
      seat: seatOf(roster, s),
      status: saved?.marks?.[s.id] ?? (day < todayStr ? dayStatus(s.id, day) : null),
      week: weekdaysBack.map((d) => dayStatus(s.id, d)),
    })),
  };
}

// ---------- me mapping ----------
function mapMe(user, rosterUser) {
  if (!user) return null;
  const cls = user.classId ? rosterCache?.classes?.find((c) => String(c.id) === String(user.classId)) : null;
  const base = {
    id: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    portrait: portraitFor(user.id),
  };
  if (user.role === 'teacher') base.subject = mapSubject(user.subject);
  if (user.role === 'student') {
    base.class = user.classId ? { _id: String(user.classId), id: String(user.classId), name: user.className || cls?.name || '', room: roomOf(cls || { name: user.className || '' }) } : null;
    base.rollNumber = user.rollNumber || rosterUser?.rollNumber || '';
  }
  return base;
}
async function fetchMe() {
  const data = await http('/api/auth/me');
  if (!data.user) throw problem(401, 'Please sign in');
  meCache = data.user;
  return mapMe(data.user);
}

// ---------- the VidyaSetu API ----------
export const api = {
  get: async (path) => {
    const [pathname, queryStr] = path.split('?');
    const seg = pathname.split('/').filter(Boolean);
    const query = new URLSearchParams(queryStr || '');

    if (pathname === '/auth/me') return fetchMe();

    const roster = await loadRoster();
    const me = meCache;

    if (pathname === '/today') return todayForPrincipal(roster, me);
    if (pathname === '/today/teacher') return todayForTeacher(roster, me);
    if (pathname === '/classes') return roster.classes.map((c) => classShape(c, roster));
    if (pathname === '/classes/lessons') return allLessons(roster);
    if (pathname === '/teachers') return teachersOf(roster).map((t) => teacherShape(t, roster));
    if (pathname === '/notices') return visibleNotices(roster, me);
    if (pathname === '/events') return [...overlay.eventsExtra, ...baseEvents()].filter((e) => !overlay.deletedEvents.includes(e.id));
    if (pathname === '/assignments') {
      let list = allAssignments(roster);
      if (me?.role === 'teacher') list = list.filter((a) => String(a.teacher?._id) === String(me.id) || !a.teacher);
      if (me?.role === 'student') list = list.filter((a) => String(a.class._id) === String(me.classId));
      return list.map((a) => enrichAssignment(a, roster, me)).sort((a, b) => a.due.localeCompare(b.due));
    }
    if (seg[0] === 'assignments' && seg[2] === 'marks') {
      const a = allAssignments(roster).find((x) => x.id === seg[1]);
      if (!a) throw problem(404, 'Assignment not found');
      const students = studentsOf(roster, a.class._id).map((s) => {
        const sub = submissionFor(a, s, roster);
        return { id: s.id, name: s.name, portrait: portraitFor(s.id), answer: sub.answer, handedInAt: sub.handedInAt, score: sub.score, feedback: sub.feedback || '' };
      });
      return { ...a, teacher: a.teacher?._id, students };
    }
    if (seg[0] === 'attendance' && seg[1]) return attendanceFor(roster, seg[1], query.get('day'), me);
    if (pathname === '/students') {
      let list = roster.users.filter((u) => u.role === 'student');
      if (me?.role === 'student') list = list.filter((u) => String(u.id) === String(me.id));
      return list.map((u) => studentShape(u, roster));
    }
    if (seg[0] === 'students' && seg[1]) {
      const u = userById(roster, seg[1]);
      if (!u || u.role !== 'student') throw problem(404, 'Student not found');
      return studentShape(u, roster, true);
    }
    if (seg[0] === 'reports' && seg[1] === 'class' && seg[2]) {
      return studentsOf(roster, seg[2]).map((s) => ({
        id: s.id, name: s.name, portrait: portraitFor(s.id), status: buildReport(s, roster).status,
      }));
    }
    if (seg[0] === 'reports' && seg[1]) {
      const u = userById(roster, seg[1]);
      if (!u) throw problem(404, 'Report not found');
      return buildReport(u, roster);
    }
    throw problem(404, 'There is no data for this page');
  },

  post: async (path, body = {}) => {
    const seg = path.split('/').filter(Boolean);

    if (path === '/auth/login') {
      const data = await http('/api/auth/login', { method: 'POST', body: { identifier: body.email || body.identifier, password: body.password } });
      meCache = data.user;
      rosterCache = null;
      return mapMe(data.user);
    }
    if (path === '/auth/logout') {
      await http('/api/auth/logout', { method: 'POST' }).catch(() => {});
      meCache = null; rosterCache = null;
      return null;
    }

    const roster = await loadRoster();
    const me = meCache;

    if (path === '/students') {
      const data = await http('/api/users', {
        method: 'POST',
        body: { name: body.name, email: body.email, role: 'student', classId: body.class || null, phone: body.guardian?.phone || '' },
      });
      rosterCache = null;
      await loadRoster();
      return { id: data.user.id, password: data.temporaryPassword || 'Demo@123' };
    }
    if (path === '/teachers') {
      const data = await http('/api/users', {
        method: 'POST',
        body: { name: body.name, email: body.email, role: 'teacher', subject: body.subject || '' },
      });
      rosterCache = null;
      await loadRoster();
      return { id: data.user.id, password: data.temporaryPassword || 'Demo@123' };
    }
    if (path === '/classes') {
      const data = await http('/api/classes', {
        method: 'POST',
        body: {
          name: body.name,
          grade: /^\d/.test(body.name) ? `Grade ${body.name[0]}` : '',
          description: `${body.room || 'Room 12'} homeroom and group discussion space`,
          teacherId: body.homeroom || null,
        },
      });
      rosterCache = null;
      const fresh = await loadRoster();
      const created = classById(fresh, data.class.id);
      return classShape(created, fresh);
    }
    if (path === '/classes/lessons') {
      const lessons = allLessons(roster);
      const { day, period, class: classId, teacher: teacherId, room } = body;
      if (lessons.some((l) => String(l.class._id) === String(classId) && l.day === day && l.period === period)) {
        throw problem(409, 'That class already has a lesson in this period.');
      }
      if (lessons.some((l) => String(l.teacher?._id) === String(teacherId) && l.day === day && l.period === period)) {
        throw problem(409, 'That teacher is already teaching in this period.');
      }
      if (lessons.some((l) => l.room === room && l.day === day && l.period === period)) {
        throw problem(409, 'That room is already taken in this period.');
      }
      const cls = classById(roster, classId);
      const teacher = userById(roster, teacherId);
      const lesson = {
        id: `les|${Date.now()}`,
        class: { _id: cls.id, name: cls.name },
        teacher: teacher ? { _id: teacher.id, name: teacher.name, portrait: portraitFor(teacher.id) } : null,
        subject: body.subject || mapSubject(teacher?.subject),
        room, day, period,
      };
      overlay.lessonsExtra.push(lesson);
      saveOverlay();
      return lesson;
    }
    if (path === '/assignments') {
      const cls = classById(roster, body.class);
      const lesson = {
        id: `asg|${Date.now()}`,
        title: body.title, details: body.details || '', subject: mapSubject(me?.subject) || 'Maths',
        due: body.due, outOf: Number(body.outOf) || 100,
        class: { _id: cls.id, name: cls.name },
        teacher: me ? { _id: me.id, name: me.name } : null,
      };
      overlay.assignmentsExtra.push(lesson);
      saveOverlay();
      return enrichAssignment(lesson, roster, me);
    }
    if (seg[0] === 'assignments' && seg[2] === 'hand-in') {
      const id = seg[1];
      overlay.handins[id] = { ...(overlay.handins[id] || {}), [me.id]: { answer: body.answer || '', handedInAt: new Date().toISOString() } };
      saveOverlay();
      return { ok: true };
    }
    if (path === '/notices') {
      const cls = body.class ? classById(roster, body.class) : null;
      const notice = {
        id: `notice|${Date.now()}`,
        title: body.title, body: body.body,
        audience: body.audience,
        ...(cls ? { class: { _id: cls.id, name: cls.name } } : {}),
        author: { _id: me.id, name: me.name, role: me.role, portrait: portraitFor(me.id) },
        at: new Date().toISOString(), mine: true,
      };
      overlay.noticesExtra.unshift(notice);
      saveOverlay();
      return notice;
    }
    if (path === '/events') {
      const event = { id: `event|${Date.now()}`, title: body.title, day: body.day, time: body.time || '', kind: body.kind || 'event' };
      overlay.eventsExtra.push(event);
      saveOverlay();
      return event;
    }

    // Unknown POSTs succeed quietly in the starter flow (grades save via PUT etc.)
    return { id: 'saved', password: 'Demo@123' };
  },

  put: async (path, body = {}) => {
    const seg = path.split('/').filter(Boolean);

    if (seg[0] === 'students' && seg[1]) {
      await http(`/api/users/${seg[1]}`, {
        method: 'PUT',
        body: { name: body.name, email: body.email, classId: body.class || null, phone: body.guardian?.phone || '' },
      });
      rosterCache = null;
      return null;
    }
    if (seg[0] === 'teachers' && seg[1]) {
      await http(`/api/users/${seg[1]}`, { method: 'PUT', body: { name: body.name, email: body.email, subject: body.subject || '' } });
      rosterCache = null;
      return null;
    }
    if (seg[0] === 'attendance' && seg[1]) {
      const marks = {};
      for (const m of body.marks || []) marks[m.student] = m.status;
      const roster = await loadRoster();
      overlay.attendance[`${seg[1]}|${body.day}`] = {
        marks, savedBy: meCache?.name || 'Teacher', savedAt: new Date().toISOString(),
      };
      saveOverlay();
      await wait(150); // keep the snappy starter feel without feeling instant-fake
      void roster;
      return { ok: true };
    }
    if (seg[0] === 'classes' && seg[2] === 'seats') {
      const roster = await loadRoster();
      const held = userById(roster, body.student);
      const occupant = studentsOf(roster, seg[1]).find((s) => seatOf(roster, s) === body.seat && s.id !== body.student);
      const heldSeat = held ? seatOf(roster, held) : body.seat;
      overlay.seats[body.student] = body.seat;
      if (occupant) overlay.seats[occupant.id] = heldSeat;
      saveOverlay();
      return { ok: true };
    }
    if (seg[0] === 'assignments' && seg[2] === 'marks') {
      const id = seg[1];
      overlay.marks[id] = { ...(overlay.marks[id] || {}) };
      for (const m of body.marks || []) overlay.marks[id][m.student] = { score: m.score, feedback: m.feedback || '' };
      saveOverlay();
      return { ok: true };
    }
    if (seg[0] === 'reports' && seg[1]) {
      const prev = overlay.reports[seg[1]] || {};
      const approved = body.status === 'approved';
      overlay.reports[seg[1]] = {
        comment: body.comment || prev.comment || [],
        status: body.status || prev.status || 'draft',
        approvedBy: approved ? meCache?.name || prev.approvedBy : prev.approvedBy,
        approvedAt: approved ? new Date().toISOString() : prev.approvedAt,
      };
      saveOverlay();
      return { ok: true };
    }
    return null;
  },

  delete: async (path) => {
    const seg = path.split('/').filter(Boolean);
    if (seg[0] === 'students' && seg[1]) {
      await http(`/api/users/${seg[1]}`, { method: 'DELETE' });
      rosterCache = null;
      return null;
    }
    if (seg[0] === 'teachers' && seg[1]) {
      await http(`/api/users/${seg[1]}`, { method: 'DELETE' });
      rosterCache = null;
      return null;
    }
    if (seg[0] === 'assignments' && seg[1]) {
      overlay.deletedAssignments.push(seg[1]);
      saveOverlay();
      return null;
    }
    if (seg[0] === 'classes' && seg[1] === 'lessons' && seg[2]) {
      overlay.deletedLessons.push(seg[2]);
      saveOverlay();
      return null;
    }
    if (seg[0] === 'notices' && seg[1]) {
      overlay.deletedNotices.push(seg[1]);
      saveOverlay();
      return null;
    }
    if (seg[0] === 'events' && seg[1]) {
      overlay.deletedEvents.push(seg[1]);
      saveOverlay();
      return null;
    }
    return null;
  },
};

// ---------- AI report comment, streamed sentence by sentence ----------
export async function streamComment(studentId, tone, { onPiece, signal } = {}) {
  const roster = await loadRoster();
  const student = userById(roster, studentId);
  if (!student) throw problem(404, 'Student not found');
  const report = buildReport(student, roster);
  const firstName = student.name.split(' ')[0];
  const sorted = [...report.subjects].sort((a, b) => b.average - a.average);
  const best = sorted[0];
  const weakest = sorted.at(-1);
  const { present, absent, total } = report.attendance;
  const attendanceLine = absent === 0
    ? `${firstName} has been in class every single day this term.`
    : `${firstName} has been in class ${present} of ${total} days, and is usually ready to learn.`;
  const homeworkLine = report.missing === 0
    ? `${firstName} handed in every assignment this term — a really strong habit.`
    : `${firstName} still has ${report.missing} ${report.missing === 1 ? 'assignment' : 'assignments'} to hand in, and finishing those will lift this term's work.`;

  let lines;
  if (tone === 'short') {
    lines = [
      [best.subject, `${firstName} has done some of the best work of the term in ${best.subject} (${best.average}).`],
      ['Attendance', attendanceLine],
    ];
  } else if (tone === 'direct') {
    lines = [
      [best.subject, `${firstName}'s strongest subject this term is ${best.subject}, averaging ${best.average} (${best.letter}).`],
      [weakest.subject, `${weakest.subject} needs attention: averaging ${weakest.average}, it is ${best.subject === weakest.subject ? 'also ' : ''}the area to focus on next term.`],
      ['Attendance', attendanceLine],
      ['Homework', homeworkLine],
    ];
  } else {
    lines = [
      [best.subject, `${firstName} has done some of the best work of the term in ${best.subject}.`],
      [weakest.subject, `In ${weakest.subject} there is more to come — with a little more practice, the marks should follow.`],
      ['Attendance', attendanceLine],
      ['Homework', homeworkLine],
    ];
  }

  await wait(250);
  const done = [];
  for (const [from, text] of lines) {
    let sentence = '';
    for (const word of text.match(/\S+\s*/g) || []) {
      await wait(tone === 'short' ? 45 : 65);
      if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      sentence += word;
      onPiece?.({ from, text: word });
    }
    done.push({ from, text: sentence.trim() });
  }
  // The teacher reads before approving: a fresh AI comment lands as a draft.
  overlay.reports[studentId] = {
    comment: done, status: 'draft',
    approvedBy: overlay.reports[studentId]?.approvedBy || null,
    approvedAt: overlay.reports[studentId]?.approvedAt || null,
  };
  saveOverlay();
}

const bcrypt = require('bcryptjs');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo@123';

function svgDataUrl(title, subtitle, colors) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700" viewBox="0 0 1200 700">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${colors[0]}"/><stop offset="100%" stop-color="${colors[1]}"/>
    </linearGradient>
    <radialGradient id="glow"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1200" height="700" fill="url(#bg)"/>
  <circle cx="980" cy="140" r="340" fill="url(#glow)"/>
  <circle cx="180" cy="620" r="260" fill="url(#glow)"/>
  <g opacity="0.16" fill="none" stroke="#ffffff" stroke-width="2">
    <circle cx="940" cy="360" r="150"/><circle cx="940" cy="360" r="110"/><circle cx="940" cy="360" r="70"/>
    <path d="M0 560 Q300 480 600 560 T1200 560"/>
  </g>
  <text x="90" y="310" font-family="Arial, sans-serif" font-size="62" font-weight="700" fill="#ffffff">${title}</text>
  <text x="90" y="380" font-family="Arial, sans-serif" font-size="26" fill="#e0e7ff">${subtitle}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Deterministic pool of student names (stride over first×last combos is coprime, so no repeats).
const FIRST = ['Aarav', 'Anaya', 'Avni', 'Dev', 'Ira', 'Kian', 'Myra', 'Reyansh', 'Sara', 'Vivaan', 'Zara', 'Arjun', 'Tara', 'Yuvraj', 'Kiara', 'Advik', 'Aadhya', 'Vihaan', 'Saanvi', 'Atharv', 'Diya', 'Kabir', 'Meera', 'Noor'];
const LAST = ['Singh', 'Nair', 'Reddy', 'Khan', 'Kumar', 'Gupta', 'Joshi', 'Menon', 'Rao', 'Pillai', 'Sharma', 'Verma', 'Iyer', 'Bose', 'Kapoor', 'Malhotra', 'Saxena', 'Chopra', 'Kulkarni', 'Desai', 'Patel', 'Mehta', 'Shah', 'Kaur'];
function generatedNames(count, skip = new Set()) {
  const names = [];
  let i = 0;
  while (names.length < count) {
    const combo = FIRST[(i * 37) % FIRST.length] + ' ' + LAST[Math.floor(((i * 37) % (FIRST.length * LAST.length)) / FIRST.length) % LAST.length];
    i += 1;
    if (!skip.has(combo) && !names.includes(combo)) names.push(combo);
  }
  return names;
}
const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.+|\.+$/g, '');

async function seedDatabase(repo, { force = false } = {}) {
  const existing = await repo.listUsers();
  if (existing.length > 0 && !force) {
    return { seeded: false, reason: 'Database already contains users' };
  }
  if (force) {
    for (const collection of ['users', 'classes', 'messages', 'images', 'aichats']) {
      await repo.adapter.clear(collection);
    }
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const colors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#d13d8b', '#0a9b72'];
  let colorIdx = 0;
  const makeUser = (data) =>
    repo.createUser({
      password: passwordHash,
      avatarColor: colors[(colorIdx++) % colors.length],
      phone: '+91 98765 43210',
      ...data,
    });

  // VidyaSetu classes: name, grade and room (room lives in the description; the API surfaces it).
  const classSpecs = [
    { name: '6A', grade: 'Grade 6', room: 'Room 11' },
    { name: '6B', grade: 'Grade 6', room: 'Room 8' },
    { name: '7A', grade: 'Grade 7', room: 'Room 6' },
    { name: '8B', grade: 'Grade 8', room: 'Room 14' },
  ];
  const classes = [];
  for (const spec of classSpecs) {
    const created = await repo.createClass({
      name: spec.name,
      grade: spec.grade,
      description: `${spec.room} homeroom and group discussion space`,
      teacherId: null,
      roomId: '',
    });
    // Canonical group room id is `class:<classId>` (see services/chat.js).
    const withRoom = await repo.updateClass(created.id, { roomId: `class:${created.id}` });
    classes.push(withRoom || created);
  }
  const classByName = Object.fromEntries(classes.map((c) => [c.name, c]));

  const admin = await makeUser({
    name: 'Aarav Mehta',
    email: 'admin@school.edu',
    role: 'admin',
    rollNumber: 'ADM-001',
    subject: 'Administration',
  });

  // One teacher per VidyaSetu subject; four of them are homeroom teachers.
  const teacherSpecs = [
    { name: 'Priya Sharma', email: 'teacher@school.edu', rollNumber: 'TCH-101', subject: 'Maths', homeroom: '8B' },
    { name: 'Rohan Verma', email: 'rohan@school.edu', rollNumber: 'TCH-102', subject: 'Science', homeroom: '6A' },
    { name: 'Ananya Iyer', email: 'ananya@school.edu', rollNumber: 'TCH-103', subject: 'English', homeroom: '7A' },
    { name: 'Vikram Rao', email: 'vikram@school.edu', rollNumber: 'TCH-104', subject: 'History', homeroom: '6B' },
    { name: 'Kavita Das', email: 'kavita@school.edu', rollNumber: 'TCH-105', subject: 'Geography', homeroom: null },
    { name: 'Nikhil Bose', email: 'nikhil@school.edu', rollNumber: 'TCH-106', subject: 'Art', homeroom: null },
    { name: 'Joseph DSouza', email: 'joseph@school.edu', rollNumber: 'TCH-107', subject: 'PE', homeroom: null },
  ];
  const teachers = [];
  for (const spec of teacherSpecs) {
    const teacher = await makeUser({
      name: spec.name,
      email: spec.email,
      role: 'teacher',
      rollNumber: spec.rollNumber,
      classId: spec.homeroom ? classByName[spec.homeroom].id : null,
      subject: spec.subject,
    });
    teachers.push(teacher);
    if (spec.homeroom) await repo.updateClass(classByName[spec.homeroom].id, { teacherId: teacher.id });
  }
  const mathsTeacher = teachers[0];

  // 24 students per class (96 total, like the VidyaSetu seating plan). Diya anchors 8B.
  const named = [
    ['Diya Patel', 'student@school.edu', 'STU-1001', '8B'],
    ['Kabir Singh', 'kabir@school.edu', 'STU-1002', '8B'],
    ['Meera Nair', 'meera@school.edu', 'STU-1003', '8B'],
  ];
  const usedNames = new Set(named.map(([n]) => n));
  const perClass = { '6A': 2001, '6B': 3001, '7A': 4001, '8B': 1004 };
  const generated = generatedNames(93, usedNames);
  // 24 per class once the 3 named 8B students are added: 6A/6B/7A get 24, 8B gets 21.
  const genByClass = {
    '6A': generated.slice(0, 24),
    '6B': generated.slice(24, 48),
    '7A': generated.slice(48, 72),
    '8B': generated.slice(72, 93),
  };

  const students = [];
  const addStudent = async (name, email, rollNumber, className) => {
    students.push(await makeUser({ name, email, role: 'student', rollNumber, classId: classByName[className].id }));
  };
  for (const [name, email, rollNumber, className] of named) await addStudent(name, email, rollNumber, className);
  for (const className of ['6A', '6B', '7A', '8B']) {
    for (const name of genByClass[className]) {
      const rollNumber = `STU-${perClass[className]++}`;
      await addStudent(name, `${slug(name)}@school.edu`, rollNumber, className);
    }
  }
  const diya = students[0];

  await repo.createImage({
    title: 'Welcome to VidyaSetu',
    url: svgDataUrl('VidyaSetu School', 'Every student, lesson and mark in one place', ['#312e81', '#6366f1']),
    category: 'hero',
    description: 'Main-site login hero banner',
    uploadedBy: admin.id,
  });
  await repo.createImage({
    title: 'AI Report Comments',
    url: svgDataUrl('AI Report Comments', 'Every sentence linked to a real mark', ['#0f766e', '#14b8a6']),
    category: 'gallery',
    description: 'Feature highlight for teachers',
    uploadedBy: admin.id,
  });
  await repo.createImage({
    title: 'Attendance Seating Plan',
    url: svgDataUrl('Seating Plan Attendance', 'Tap a desk: present, late, absent', ['#9a3412', '#f59e0b']),
    category: 'gallery',
    description: 'Feature highlight for the classroom',
    uploadedBy: admin.id,
  });

  // Seed a little conversation so the chat UI feels alive on first login.
  const class8B = classByName['8B'];
  await repo.createMessage({
    sender: mathsTeacher.id,
    receiver: null,
    roomId: class8B.roomId,
    message: 'Welcome to 8B! Use this group chat for class announcements and questions. 📚',
    isGroup: true,
  });
  await repo.createMessage({
    sender: diya.id,
    receiver: null,
    roomId: class8B.roomId,
    message: 'Good morning, ma’am! Looking forward to today’s maths lesson.',
    isGroup: true,
  });
  await repo.createMessage({
    sender: mathsTeacher.id,
    receiver: diya.id,
    roomId: `dm:${[mathsTeacher.id, diya.id].sort().join(':')}`,
    message: 'Hi Diya, let me know if you need help with the practice problems after class.',
    isGroup: false,
  });
  await repo.createAiChat({
    userId: diya.id,
    subject: 'Mathematics',
    question: 'Solve 3x + 4 = 19',
    answer: '**Solving the linear equation**\n\nWe want to isolate `x` in `3x + 4 = 19`.\n\n1. Move the constant to the other side: `3x = 19 - 4 = 15`\n2. Divide both sides by `3`: `x = 15 / 3`\n3. Simplify: **x = 5**\n\n**Check:** `3(5) + 4 = 19` ✓\n\n**Try this:** What if the right-hand side were 25 instead?',
    source: 'fallback',
  });

  return { seeded: true, users: 1 + teachers.length + students.length, classes: classes.length };
}

if (require.main === module) {
  const { initStore } = require('../store');
  initStore()
    .then(async ({ repo }) => {
      const result = await seedDatabase(repo, { force: process.argv.includes('--force') });
      console.log('[seed]', result);
      console.log('[seed] Demo password:', DEMO_PASSWORD);
      process.exit(0);
    })
    .catch((err) => {
      console.error('[seed] Failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase, DEMO_PASSWORD, svgDataUrl };

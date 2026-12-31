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
  const colors = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'];

  const classes = [];
  for (let i = 1; i <= 4; i += 1) {
    const created = await repo.createClass({
      name: `Class ${i}`,
      grade: `Grade ${i}`,
      description: `Class ${i} homeroom and group discussion space`,
      teacherId: null,
      roomId: '',
    });
    // Canonical group room id is `class:<classId>` (see services/chat.js).
    const withRoom = await repo.updateClass(created.id, { roomId: `class:${created.id}` });
    classes.push(withRoom || created);
  }

  const makeUser = (data) =>
    repo.createUser({
      password: passwordHash,
      avatarColor: colors[Math.floor(Math.random() * colors.length)],
      phone: '+91 98765 43210',
      ...data,
    });

  const admin = await makeUser({
    name: 'Aarav Mehta',
    email: 'admin@school.edu',
    role: 'admin',
    rollNumber: 'ADM-001',
    subject: 'Administration',
  });

  const teachers = [
    await makeUser({ name: 'Priya Sharma', email: 'teacher@school.edu', role: 'teacher', rollNumber: 'TCH-101', classId: classes[0].id, subject: 'Mathematics' }),
    await makeUser({ name: 'Rohan Verma', email: 'rohan@school.edu', role: 'teacher', rollNumber: 'TCH-102', classId: classes[1].id, subject: 'Science' }),
    await makeUser({ name: 'Ananya Iyer', email: 'ananya@school.edu', role: 'teacher', rollNumber: 'TCH-103', classId: classes[2].id, subject: 'English' }),
  ];
  for (let i = 0; i < 3; i += 1) {
    await repo.updateClass(classes[i].id, { teacherId: teachers[i].id });
  }

  const studentSpecs = [
    ['Diya Patel', 'student@school.edu', 'STU-1001', 0],
    ['Kabir Singh', 'kabir@school.edu', 'STU-1002', 0],
    ['Meera Nair', 'meera@school.edu', 'STU-1003', 0],
    ['Arjun Reddy', 'arjun@school.edu', 'STU-1004', 1],
    ['Sara Khan', 'sara@school.edu', 'STU-1005', 1],
    ['Ravi Kumar', 'ravi@school.edu', 'STU-1006', 2],
    ['Neha Gupta', 'neha@school.edu', 'STU-1007', 2],
    ['Ishaan Joshi', 'ishaan@school.edu', 'STU-1008', 3],
  ];
  const students = [];
  for (const [name, email, rollNumber, classIndex] of studentSpecs) {
    students.push(await makeUser({ name, email, role: 'student', rollNumber, classId: classes[classIndex].id }));
  }

  await repo.createImage({
    title: 'Welcome to Scholar Campus',
    url: svgDataUrl('Scholar Campus', 'Learn together · Ask anything · Grow every day', ['#312e81', '#6366f1']),
    category: 'hero',
    description: 'Main-site login hero banner',
    uploadedBy: admin.id,
  });
  await repo.createImage({
    title: 'AI Homework Lab',
    url: svgDataUrl('AI Homework Lab', 'Step-by-step guidance, whenever you need it', ['#0f766e', '#14b8a6']),
    category: 'gallery',
    description: 'Feature highlight for the student portal',
    uploadedBy: admin.id,
  });
  await repo.createImage({
    title: 'Classroom Collaboration',
    url: svgDataUrl('Classroom Collaboration', 'Real-time chat for every class group', ['#9a3412', '#f59e0b']),
    category: 'gallery',
    description: 'Feature highlight for teachers and students',
    uploadedBy: admin.id,
  });

  // Seed a little conversation so the chat UI feels alive on first login.
  await repo.createMessage({
    sender: teachers[0].id,
    receiver: null,
    roomId: classes[0].roomId,
    message: 'Welcome to Class 1! Use this group chat for class announcements and questions. 📚',
    isGroup: true,
  });
  await repo.createMessage({
    sender: students[0].id,
    receiver: null,
    roomId: classes[0].roomId,
    message: 'Good morning, ma’am! Looking forward to today’s algebra lesson.',
    isGroup: true,
  });
  await repo.createMessage({
    sender: teachers[0].id,
    receiver: students[0].id,
    roomId: `dm:${[teachers[0].id, students[0].id].sort().join(':')}`,
    message: 'Hi Diya, let me know if you need help with the practice problems after class.',
    isGroup: false,
  });
  await repo.createAiChat({
    userId: students[0].id,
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

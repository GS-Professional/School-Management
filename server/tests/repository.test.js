const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MemoryAdapter = require('../store/adapters/memoryAdapter');
const Repository = require('../store/repository');
const { seedDatabase } = require('../seeds/seed');
const { canPrivateChat, canAccessClass, privateRoomId, classRoomId } = require('../services/chat');

async function seededRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'school-test-'));
  const repo = new Repository(new MemoryAdapter(path.join(dir, 'store.json')), 'memory');
  await seedDatabase(repo, { force: true });
  return repo;
}

test('seed creates principal, subject teachers, students and VidyaSetu classes', async () => {
  const repo = await seededRepo();
  const users = await repo.listUsers();
  assert.equal(users.length, 104); // 1 principal + 7 teachers + 96 students
  assert.equal(users.filter((u) => u.role === 'admin').length, 1);
  assert.equal(users.filter((u) => u.role === 'teacher').length, 7);
  assert.equal(users.filter((u) => u.role === 'student').length, 96);
  const classes = await repo.listClasses();
  assert.deepEqual(classes.map((c) => c.name).sort(), ['6A', '6B', '7A', '8B']);
  // 24 students in every class, with unique emails and roll numbers
  const students = users.filter((u) => u.role === 'student');
  for (const cls of classes) {
    assert.equal(students.filter((s) => String(s.classId) === String(cls.id)).length, 24);
  }
  assert.equal(new Set(students.map((s) => s.email)).size, 96);
  assert.equal(new Set(students.map((s) => s.rollNumber)).size, 96);
});

test('public user listings never expose passwords', async () => {
  const repo = await seededRepo();
  for (const u of await repo.listUsers()) assert.equal(u.password, undefined);
  const byRoll = await repo.getUserByRollNumber('STU-1001');
  assert.equal(byRoll.name, 'Diya Patel');
  // Internal lookups keep the hash (needed for login); publicUser() strips it.
  assert.ok(byRoll.password);
  assert.equal(Repository.publicUser(byRoll).password, undefined);
});

test('each class stores the canonical group room id', async () => {
  const repo = await seededRepo();
  for (const cls of await repo.listClasses()) {
    assert.equal(cls.roomId, classRoomId(cls.id));
  }
  const class8B = (await repo.listClasses()).find((c) => c.name === '8B');
  const messages = await repo.listMessages(classRoomId(class8B.id));
  assert.ok(messages.length >= 2);
});

test('private chat is allowed only for permitted pairs', async () => {
  const repo = await seededRepo();
  const diya = await repo.getUserByRollNumber('STU-1001'); // 8B student
  const priya = await repo.getUserByRollNumber('TCH-101'); // 8B homeroom (Maths)
  const class6A = (await repo.listClasses()).find((c) => c.name === '6A');
  const otherStudent = (await repo.listUsers({ role: 'student' })).find((u) => String(u.classId) === String(class6A.id));
  const admin = await repo.getUserByEmail('admin@school.edu');

  assert.equal(await canPrivateChat(diya, priya, repo), true);
  assert.equal(await canPrivateChat(diya, otherStudent, repo), false); // different classes
  assert.equal(await canPrivateChat(admin, otherStudent, repo), true);
  assert.equal(await canPrivateChat(diya, diya, repo), false);
  assert.equal(privateRoomId(diya.id, priya.id), privateRoomId(priya.id, diya.id));
});

test('class group access matches membership', async () => {
  const repo = await seededRepo();
  const diya = await repo.getUserByRollNumber('STU-1001');
  const class6A = (await repo.listClasses()).find((c) => c.name === '6A');
  const otherStudent = (await repo.listUsers({ role: 'student' })).find((u) => String(u.classId) === String(class6A.id));
  const class8B = (await repo.listClasses()).find((c) => c.name === '8B');
  assert.equal(await canAccessClass(diya, class8B.id, repo), true);
  assert.equal(await canAccessClass(otherStudent, class8B.id, repo), false);
});

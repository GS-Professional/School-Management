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

test('seed creates admin, teachers, students and classes', async () => {
  const repo = await seededRepo();
  const users = await repo.listUsers();
  assert.equal(users.length, 12);
  assert.equal(users.filter((u) => u.role === 'admin').length, 1);
  assert.equal(users.filter((u) => u.role === 'teacher').length, 3);
  assert.equal(users.filter((u) => u.role === 'student').length, 8);
  assert.equal((await repo.listClasses()).length, 4);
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
  const class1 = (await repo.listClasses()).find((c) => c.name === 'Class 1');
  const messages = await repo.listMessages(classRoomId(class1.id));
  assert.ok(messages.length >= 2);
});

test('private chat is allowed only for permitted pairs', async () => {
  const repo = await seededRepo();
  const diya = await repo.getUserByRollNumber('STU-1001'); // Class 1 student
  const priya = await repo.getUserByRollNumber('TCH-101'); // Class 1 teacher
  const arjun = await repo.getUserByRollNumber('STU-1004'); // Class 2 student
  const admin = await repo.getUserByEmail('admin@school.edu');

  assert.equal(await canPrivateChat(diya, priya, repo), true);
  assert.equal(await canPrivateChat(diya, arjun, repo), false); // different classes
  assert.equal(await canPrivateChat(admin, arjun, repo), true);
  assert.equal(await canPrivateChat(diya, diya, repo), false);
  assert.equal(privateRoomId(diya.id, priya.id), privateRoomId(priya.id, diya.id));
});

test('class group access matches membership', async () => {
  const repo = await seededRepo();
  const diya = await repo.getUserByRollNumber('STU-1001');
  const arjun = await repo.getUserByRollNumber('STU-1004');
  const class1 = (await repo.listClasses()).find((c) => c.name === 'Class 1');
  assert.equal(await canAccessClass(diya, class1.id, repo), true);
  assert.equal(await canAccessClass(arjun, class1.id, repo), false);
});

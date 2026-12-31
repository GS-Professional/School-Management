const { Repository } = require('../store');

function privateRoomId(a, b) {
  return `dm:${[String(a), String(b)].sort().join(':')}`;
}

function classRoomId(classId) {
  return `class:${classId}`;
}

/**
 * Authorization rule for private chat:
 * - Admin may message anyone.
 * - Student <-> teacher assigned to the student's class (or class teacher).
 * - Student <-> student in the same class (classmates).
 * - Teacher <-> teacher (staff collaboration).
 */
async function canPrivateChat(userA, userB, repo) {
  if (!userA || !userB) return false;
  if (userA.role === 'admin' || userB.role === 'admin') return true;
  if (userA.role === 'teacher' && userB.role === 'teacher') return true;
  if (String(userA.id) === String(userB.id)) return false;

  if (userA.role === 'student' && userB.role === 'teacher') {
    return await isTeacherOfStudent(userB, userA, repo);
  }
  if (userA.role === 'teacher' && userB.role === 'student') {
    return await isTeacherOfStudent(userA, userB, repo);
  }
  if (userA.role === 'student' && userB.role === 'student') {
    return Boolean(userA.classId && String(userA.classId) === String(userB.classId));
  }
  return false;
}

async function isTeacherOfStudent(teacher, student, repo) {
  if (!teacher || !student || teacher.role !== 'teacher' || student.role !== 'student') return false;
  if (teacher.classId && student.classId && String(teacher.classId) === String(student.classId)) return true;
  if (student.classId) {
    const cls = await repo.getClassById(student.classId);
    if (cls && cls.teacherId && String(cls.teacherId) === String(teacher.id)) return true;
  }
  // Teachers assigned as subject teachers to the student's class
  const classes = await repo.listClasses();
  return classes.some(
    (c) => String(c.teacherId) === String(teacher.id) && student.classId && String(c.id) === String(student.classId)
  );
}

async function canAccessClass(user, classId, repo) {
  if (!user || !classId) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') {
    if (user.classId && String(user.classId) === String(classId)) return true;
    const cls = await repo.getClassById(classId);
    return Boolean(cls && cls.teacherId && String(cls.teacherId) === String(user.id));
  }
  return Boolean(user.classId && String(user.classId) === String(classId));
}

async function serializeMessages(messages, repo) {
  const users = await repo.listUsers();
  const byId = new Map(users.map((u) => [String(u.id), u]));
  return messages.map((m) => {
    const sender = byId.get(String(m.sender));
    return {
      id: m.id,
      roomId: m.roomId,
      sender: m.sender,
      senderName: sender ? sender.name : 'Unknown',
      senderRole: sender ? sender.role : 'student',
      avatarColor: sender ? sender.avatarColor : '#64748b',
      receiver: m.receiver || null,
      message: m.message,
      isGroup: Boolean(m.isGroup),
      timestamp: m.timestamp,
    };
  });
}

module.exports = {
  privateRoomId,
  classRoomId,
  canPrivateChat,
  canAccessClass,
  isTeacherOfStudent,
  serializeMessages,
};

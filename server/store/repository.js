/**
 * Repository layer: identical async API for MongoDB (Mongoose) and the
 * zero-config local JSON adapter used when no MongoDB server is available.
 */
class Repository {
  constructor(adapter, mode) {
    this.adapter = adapter;
    this.mode = mode; // 'mongodb' | 'memory'
  }

  static publicUser(user) {
    if (!user) return null;
    const { password, ...rest } = user;
    return rest;
  }

  // ---------- Users ----------
  async listUsers(filter = {}) {
    let users = await this.adapter.loadAll('users');
    if (filter.role) users = users.filter((u) => u.role === filter.role);
    if (filter.classId) users = users.filter((u) => String(u.classId) === String(filter.classId));
    if (filter.excludeId) users = users.filter((u) => String(u.id) !== String(filter.excludeId));
    if (filter.search) {
      const q = String(filter.search).toLowerCase();
      users = users.filter((u) =>
        [u.name, u.email, u.rollNumber, u.subject].some((v) => v && String(v).toLowerCase().includes(q))
      );
    }
    users.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return users.map(Repository.publicUser);
  }

  async getUserById(id) {
    if (!id) return null;
    const users = await this.adapter.loadAll('users');
    return users.find((u) => String(u.id) === String(id)) || null;
  }

  async getUserByEmail(email) {
    if (!email) return null;
    const q = String(email).toLowerCase().trim();
    const users = await this.adapter.loadAll('users');
    return users.find((u) => String(u.email).toLowerCase() === q) || null;
  }

  async getUserByRollNumber(rollNumber) {
    if (!rollNumber) return null;
    const q = String(rollNumber).toLowerCase().trim();
    const users = await this.adapter.loadAll('users');
    return users.find((u) => u.rollNumber && String(u.rollNumber).toLowerCase() === q) || null;
  }

  async createUser(data) {
    const created = await this.adapter.insert('users', {
      ...data,
      lastActive: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
    return Repository.publicUser(created);
  }

  async updateUser(id, patch) {
    const updated = await this.adapter.update('users', id, patch);
    return Repository.publicUser(updated);
  }

  async deleteUser(id) {
    return this.adapter.remove('users', id);
  }

  async touchUser(id) {
    await this.adapter.update('users', id, { lastActive: new Date().toISOString() });
  }

  // ---------- Classes ----------
  async listClasses() {
    const classes = await this.adapter.loadAll('classes');
    classes.sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
    return classes;
  }

  async getClassById(id) {
    if (!id) return null;
    const classes = await this.adapter.loadAll('classes');
    return classes.find((c) => String(c.id) === String(id)) || null;
  }

  async getClassByName(name) {
    const q = String(name).trim().toLowerCase();
    const classes = await this.adapter.loadAll('classes');
    return classes.find((c) => String(c.name).toLowerCase() === q) || null;
  }

  async createClass(data) {
    return this.adapter.insert('classes', {
      ...data,
      roomId: data.roomId || `class:${data.name.trim().toLowerCase().replace(/\s+/g, '-')}`,
      createdAt: new Date().toISOString(),
    });
  }

  async updateClass(id, patch) {
    return this.adapter.update('classes', id, patch);
  }

  async deleteClass(id) {
    return this.adapter.remove('classes', id);
  }

  // ---------- Messages ----------
  async listMessages(roomId, limit = 200) {
    const messages = await this.adapter.loadAll('messages');
    return messages
      .filter((m) => String(m.roomId) === String(roomId))
      .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0))
      .slice(-limit);
  }

  async createMessage(data) {
    return this.adapter.insert('messages', {
      ...data,
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
  }

  async deleteMessagesBySender(userId) {
    const messages = await this.adapter.loadAll('messages');
    for (const m of messages) {
      if (String(m.sender) === String(userId)) await this.adapter.remove('messages', m.id);
    }
  }

  // ---------- Site Images ----------
  async listImages() {
    const images = await this.adapter.loadAll('images');
    images.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return images;
  }

  async getImageById(id) {
    const images = await this.adapter.loadAll('images');
    return images.find((i) => String(i.id) === String(id)) || null;
  }

  async createImage(data) {
    return this.adapter.insert('images', { ...data, createdAt: new Date().toISOString() });
  }

  async updateImage(id, patch) {
    return this.adapter.update('images', id, patch);
  }

  async deleteImage(id) {
    return this.adapter.remove('images', id);
  }

  // ---------- AI Homework Helper ----------
  async listAiChats(userId, limit = 50) {
    const chats = await this.adapter.loadAll('aichats');
    return chats
      .filter((c) => String(c.userId) === String(userId))
      .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))
      .slice(-limit);
  }

  async createAiChat(data) {
    return this.adapter.insert('aichats', { ...data, createdAt: new Date().toISOString() });
  }

  async clearAiChats(userId) {
    const chats = await this.adapter.loadAll('aichats');
    for (const c of chats) {
      if (String(c.userId) === String(userId)) await this.adapter.remove('aichats', c.id);
    }
  }

  async stats() {
    const [users, classes, messages, images] = await Promise.all([
      this.adapter.loadAll('users'),
      this.adapter.loadAll('classes'),
      this.adapter.loadAll('messages'),
      this.adapter.loadAll('images'),
    ]);
    return {
      students: users.filter((u) => u.role === 'student').length,
      teachers: users.filter((u) => u.role === 'teacher').length,
      classes: classes.length,
      messages: messages.length,
      images: images.length,
    };
  }
}

module.exports = Repository;

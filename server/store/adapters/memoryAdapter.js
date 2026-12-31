const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const COLLECTIONS = ['users', 'classes', 'messages', 'images', 'aichats'];
const DATA_FILE = path.join(__dirname, '..', '..', '.data', 'store.json');

class MemoryAdapter {
  constructor(dataFile) {
    this.dataFile = dataFile || process.env.SCHOOL_DATA_FILE || DATA_FILE;
    this.data = {};
    for (const name of COLLECTIONS) this.data[name] = new Map();
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(this.dataFile)) return;
      const parsed = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      for (const name of COLLECTIONS) {
        if (Array.isArray(parsed[name])) {
          for (const item of parsed[name]) {
            if (item && item.id) this.data[name].set(String(item.id), item);
          }
        }
      }
    } catch (err) {
      console.warn('[store] Could not read local data file:', err.message);
    }
  }

  persist() {
    try {
      fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
      const payload = {};
      for (const name of COLLECTIONS) payload[name] = Array.from(this.data[name].values());
      fs.writeFileSync(this.dataFile, JSON.stringify(payload, null, 2));
    } catch (err) {
      console.warn('[store] Could not persist local data file:', err.message);
    }
  }

  async loadAll(collection) {
    return Array.from(this.data[collection].values()).map((item) => ({ ...item }));
  }

  async insert(collection, obj) {
    const id = obj.id || crypto.randomUUID();
    const record = { ...obj, id, createdAt: obj.createdAt || new Date().toISOString() };
    this.data[collection].set(id, record);
    this.persist();
    return { ...record };
  }

  async update(collection, id, patch) {
    const existing = this.data[collection].get(String(id));
    if (!existing) return null;
    const updated = { ...existing, ...patch, id: existing.id };
    this.data[collection].set(existing.id, updated);
    this.persist();
    return { ...updated };
  }

  async remove(collection, id) {
    const deleted = this.data[collection].delete(String(id));
    if (deleted) this.persist();
    return deleted;
  }

  async clear(collection) {
    this.data[collection].clear();
    this.persist();
  }
}

module.exports = MemoryAdapter;

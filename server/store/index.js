const { connectMongo } = require('../config/db');
const MongoAdapter = require('./adapters/mongoAdapter');
const MemoryAdapter = require('./adapters/memoryAdapter');
const Repository = require('./repository');

async function initStore() {
  const connection = await connectMongo();
  const adapter = connection ? new MongoAdapter(connection) : new MemoryAdapter();
  return { repo: new Repository(adapter, connection ? 'mongodb' : 'memory'), connection };
}

module.exports = { initStore, Repository };

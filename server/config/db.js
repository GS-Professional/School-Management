const mongoose = require('mongoose');

/**
 * Connects to MongoDB when MONGODB_URI is configured and reachable.
 * Otherwise the app transparently falls back to a local JSON-backed store so
 * the project can be demonstrated without installing a database server.
 */
async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log('[db] MONGODB_URI not set — running with local JSON store (demo mode)');
    return null;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 2500 });
    console.log('[db] Connected to MongoDB:', uri.replace(/\/\/[^@]+@/, '//***@'));
    return mongoose.connection;
  } catch (err) {
    console.warn('[db] MongoDB unavailable, using local JSON store:', err.message);
    return null;
  }
}

module.exports = { connectMongo };

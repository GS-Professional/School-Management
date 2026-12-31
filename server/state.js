/**
 * Lightweight in-memory presence tracker shared between HTTP routes and Socket.IO.
 * Maps userId -> { socketIds: Set<string>, lastSeen: Date }
 */
const presence = new Map();

function markOnline(userId) {
  const key = String(userId);
  const entry = presence.get(key) || { socketIds: new Set(), lastSeen: new Date() };
  entry.lastSeen = new Date();
  presence.set(key, entry);
  return entry;
}

function addSocket(userId, socketId) {
  const entry = markOnline(userId);
  entry.socketIds.add(socketId);
}

function removeSocket(userId, socketId) {
  const key = String(userId);
  const entry = presence.get(key);
  if (!entry) return;
  entry.socketIds.delete(socketId);
  if (entry.socketIds.size === 0) presence.delete(key);
}

function isOnline(userId) {
  const entry = presence.get(String(userId));
  return Boolean(entry && entry.socketIds.size > 0);
}

function activeUserIds() {
  return Array.from(presence.entries())
    .filter(([, entry]) => entry.socketIds.size > 0)
    .map(([id]) => id);
}

function clearUser(userId) {
  presence.delete(String(userId));
}

module.exports = { presence, markOnline, addSocket, removeSocket, isOnline, activeUserIds, clearUser };

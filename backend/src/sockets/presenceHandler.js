/**
 * Manages active user presence and localized block-level locks per document.
 *
 * activeUsersByDoc: Map<documentId, Map<socketId, { socketId, id, name, activeBlockId }>>
 * locksByDoc:       Map<documentId, Map<blockId, { blockId, socketId, user, lockedAt }>>
 */
const activeUsersByDoc = new Map();
const locksByDoc = new Map();

function getUserMap(documentId) {
  if (!activeUsersByDoc.has(documentId)) {
    activeUsersByDoc.set(documentId, new Map());
  }
  return activeUsersByDoc.get(documentId);
}

function getLockMap(documentId) {
  if (!locksByDoc.has(documentId)) {
    locksByDoc.set(documentId, new Map());
  }
  return locksByDoc.get(documentId);
}

/**
 * Get current active users array and locks map (as plain object) for a document.
 */
function getPresenceState(documentId) {
  const users = activeUsersByDoc.has(documentId)
    ? Array.from(activeUsersByDoc.get(documentId).values())
    : [];

  const locks = {};
  if (locksByDoc.has(documentId)) {
    for (const [blockId, lock] of locksByDoc.get(documentId).entries()) {
      locks[blockId] = lock;
    }
  }

  return { activeUsers: users, locks };
}

/**
 * Register a user as active in a document room.
 */
function addUserToRoom(documentId, socketId, user = {}) {
  const users = getUserMap(documentId);
  users.set(socketId, {
    socketId,
    id: user.id || socketId,
    name: user.name || 'Anonymous',
    activeBlockId: null,
  });
  return getPresenceState(documentId);
}

/**
 * Remove a user from a document room and auto-release any blocks they locked.
 */
function removeUserFromRoom(documentId, socketId) {
  if (activeUsersByDoc.has(documentId)) {
    const users = activeUsersByDoc.get(documentId);
    users.delete(socketId);
    if (users.size === 0) {
      activeUsersByDoc.delete(documentId);
    }
  }

  const releasedBlockIds = [];
  if (locksByDoc.has(documentId)) {
    const locks = locksByDoc.get(documentId);
    for (const [blockId, lock] of locks.entries()) {
      if (lock.socketId === socketId) {
        locks.delete(blockId);
        releasedBlockIds.push(blockId);
      }
    }
    if (locks.size === 0) {
      locksByDoc.delete(documentId);
    }
  }

  return {
    activeUsers: getPresenceState(documentId).activeUsers,
    releasedBlockIds,
  };
}

/**
 * Update which block a user is currently typing in.
 */
function setUserTyping(documentId, socketId, blockId = null, isTyping = true) {
  const users = activeUsersByDoc.get(documentId);
  if (!users || !users.has(socketId)) return null;

  const entry = users.get(socketId);
  entry.activeBlockId = isTyping ? blockId : null;
  return entry;
}

/**
 * Acquire a localized lock on a specific AST block.
 * Succeeds if the block is unlocked or already locked by the same socket.
 */
function lockBlock(documentId, blockId, socketId, user = {}) {
  const locks = getLockMap(documentId);
  const existing = locks.get(blockId);

  if (existing && existing.socketId !== socketId) {
    return { ok: false, lockedBy: existing };
  }

  const lock = {
    blockId,
    socketId,
    user: {
      id: user.id || socketId,
      name: user.name || 'Anonymous',
    },
    lockedAt: new Date().toISOString(),
  };

  locks.set(blockId, lock);
  return { ok: true, lock };
}

/**
 * Release a localized block lock (only allowed by the lock owner).
 */
function unlockBlock(documentId, blockId, socketId) {
  const locks = locksByDoc.get(documentId);
  if (!locks || !locks.has(blockId)) {
    return { ok: true };
  }

  const existing = locks.get(blockId);
  if (existing.socketId !== socketId) {
    return {
      ok: false,
      reason: `Block "${blockId}" is locked by ${existing.user.name}`,
    };
  }

  locks.delete(blockId);
  if (locks.size === 0) {
    locksByDoc.delete(documentId);
  }
  return { ok: true };
}

module.exports = {
  getPresenceState,
  addUserToRoom,
  removeUserFromRoom,
  setUserTyping,
  lockBlock,
  unlockBlock,
};

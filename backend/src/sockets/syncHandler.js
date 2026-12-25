const { Server } = require('socket.io');
const yjsManager = require('./yjsManager');
const presence = require('./presenceHandler');

const ROOM_PREFIX = 'doc:';

/**
 * Helper to build a consistent Socket.io room name for a document.
 */
function getRoomName(documentId) {
  return `${ROOM_PREFIX}${documentId}`;
}

/**
 * Clean up user presence and release any held block locks when a socket leaves a document.
 */
function handleRoomExit(io, socket, documentId, reason = 'leave') {
  const room = getRoomName(documentId);
  const { activeUsers, releasedBlockIds } = presence.removeUserFromRoom(documentId, socket.id);

  socket.to(room).emit('user-left', {
    documentId,
    socketId: socket.id,
    user: socket.data.user || {},
  });

  io.to(room).emit('active-users', {
    documentId,
    activeUsers,
  });

  for (const blockId of releasedBlockIds) {
    io.to(room).emit('block-unlocked', {
      documentId,
      blockId,
      socketId: socket.id,
      reason,
    });
  }
}

/**
 * Attach Socket.io to an HTTP server and manage rooms, Yjs CRDT sync, presence & block locks.
 *
 * @param {import('http').Server} httpServer
 * @returns {Server} Socket.io server instance
 */
function setupSocketIO(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    /**
     * Join a document room for real-time collaboration.
     * Payload: { documentId: string, user?: { id?: string, name?: string } }
     */
    socket.on('join-document', async (payload = {}) => {
      const { documentId, user = {} } = payload;

      if (!documentId || typeof documentId !== 'string' || !documentId.trim()) {
        socket.emit('socket-error', { message: 'Valid documentId is required to join' });
        return;
      }

      const cleanDocId = documentId.trim();
      const room = getRoomName(cleanDocId);

      // Leave any previous document room this socket was in
      if (socket.data.documentId && socket.data.documentId !== cleanDocId) {
        const prevDocId = socket.data.documentId;
        socket.leave(getRoomName(prevDocId));
        handleRoomExit(io, socket, prevDocId, 'switch-room');
      }

      socket.data.documentId = cleanDocId;
      socket.data.user = {
        id: user.id || socket.id,
        name: user.name || 'Anonymous',
      };

      socket.join(room);

      // Hydrate Y.Doc from MongoDB if persisted state exists
      await yjsManager.loadYDocFromDB(cleanDocId);

      // Register presence
      const presenceState = presence.addUserToRoom(cleanDocId, socket.id, socket.data.user);

      // Confirm join to the requesting client
      socket.emit('joined-document', {
        documentId: cleanDocId,
        room,
        socketId: socket.id,
        user: socket.data.user,
      });

      // Send current Yjs CRDT state to the newly joined client
      socket.emit('yjs-sync-state', {
        documentId: cleanDocId,
        update: yjsManager.getEncodedState(cleanDocId),
      });

      // Send current active users and block locks to the joining client
      socket.emit('presence-state', {
        documentId: cleanDocId,
        ...presenceState,
      });

      // Notify other clients in the room & broadcast updated active user list
      socket.to(room).emit('user-joined', {
        documentId: cleanDocId,
        socketId: socket.id,
        user: socket.data.user,
      });

      io.to(room).emit('active-users', {
        documentId: cleanDocId,
        activeUsers: presenceState.activeUsers,
      });
    });

    /**
     * Yjs Sync Step 1: Client sends its state vector; server responds with missing updates (sync-step-2).
     */
    socket.on('sync-step-1', (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      if (!documentId || !payload.stateVector) {
        socket.emit('socket-error', { message: 'documentId and stateVector are required for sync-step-1' });
        return;
      }

      try {
        const diff = yjsManager.getStateDiff(documentId, payload.stateVector);
        socket.emit('sync-step-2', {
          documentId,
          update: diff,
        });
      } catch (error) {
        socket.emit('socket-error', { message: error.message });
      }
    });

    /**
     * Yjs Update: Client sends a CRDT delta update; server applies it and broadcasts to peers.
     */
    socket.on('yjs-update', (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      if (!documentId || !payload.update) {
        socket.emit('socket-error', { message: 'documentId and update are required for yjs-update' });
        return;
      }

      try {
        const applied = yjsManager.applyYjsUpdate(documentId, payload.update, socket.id);
        const room = getRoomName(documentId);

        socket.to(room).emit('yjs-update', {
          documentId,
          update: Buffer.from(applied),
          senderId: socket.id,
        });

        yjsManager.schedulePersist(documentId);
      } catch (error) {
        socket.emit('socket-error', { message: error.message });
      }
    });

    /**
     * Explicitly flush and persist the current Y.Doc state to MongoDB.
     */
    socket.on('save-document', async (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      if (!documentId) {
        socket.emit('socket-error', { message: 'documentId is required to save' });
        return;
      }

      const saved = await yjsManager.flushPersist(documentId);
      socket.emit('document-saved', { documentId, saved });
    });

    /**
     * Broadcast user typing / active block indicator to other clients in the room.
     * Payload: { documentId?: string, blockId?: string|null, isTyping?: boolean }
     */
    socket.on('user-typing', (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      if (!documentId) return;

      const isTyping = payload.isTyping !== undefined ? Boolean(payload.isTyping) : true;
      const blockId = payload.blockId || null;

      presence.setUserTyping(documentId, socket.id, blockId, isTyping);

      socket.to(getRoomName(documentId)).emit('user-typing', {
        documentId,
        socketId: socket.id,
        user: socket.data.user || {},
        blockId,
        isTyping,
      });
    });

    /**
     * Acquire a localized lock on a specific AST block.
     * Payload: { documentId?: string, blockId: string }
     */
    socket.on('lock-block', (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      const { blockId } = payload;

      if (!documentId || !blockId || typeof blockId !== 'string') {
        socket.emit('socket-error', { message: 'documentId and blockId are required to lock a block' });
        return;
      }

      const result = presence.lockBlock(documentId, blockId, socket.id, socket.data.user);
      if (!result.ok) {
        socket.emit('block-lock-rejected', {
          documentId,
          blockId,
          lockedBy: result.lockedBy,
        });
        return;
      }

      io.to(getRoomName(documentId)).emit('block-locked', {
        documentId,
        blockId,
        socketId: socket.id,
        user: result.lock.user,
        lockedAt: result.lock.lockedAt,
      });
    });

    /**
     * Release a localized lock on a specific AST block.
     * Payload: { documentId?: string, blockId: string }
     */
    socket.on('unlock-block', (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      const { blockId } = payload;

      if (!documentId || !blockId || typeof blockId !== 'string') {
        socket.emit('socket-error', { message: 'documentId and blockId are required to unlock a block' });
        return;
      }

      const result = presence.unlockBlock(documentId, blockId, socket.id);
      if (!result.ok) {
        socket.emit('socket-error', { message: result.reason });
        return;
      }

      io.to(getRoomName(documentId)).emit('block-unlocked', {
        documentId,
        blockId,
        socketId: socket.id,
        reason: 'manual',
      });
    });

    /**
     * Explicitly leave a document room.
     */
    socket.on('leave-document', async (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      if (!documentId) return;

      const room = getRoomName(documentId);
      socket.leave(room);

      if (socket.data.documentId === documentId) {
        socket.data.documentId = null;
      }

      handleRoomExit(io, socket, documentId, 'leave');

      const roomSockets = io.sockets.adapter.rooms.get(room);
      if (!roomSockets || roomSockets.size === 0) {
        await yjsManager.flushPersist(documentId);
      }
    });

    /**
     * Clean up presence, block locks, and pending saves on unexpected disconnect.
     */
    socket.on('disconnecting', () => {
      const documentId = socket.data.documentId;
      if (!documentId) return;

      const room = getRoomName(documentId);
      handleRoomExit(io, socket, documentId, 'disconnect');

      const roomSockets = io.sockets.adapter.rooms.get(room);
      if (roomSockets && roomSockets.size <= 1) {
        yjsManager.flushPersist(documentId);
      }
    });
  });

  return io;
}

module.exports = { setupSocketIO, getRoomName };

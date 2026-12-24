const { Server } = require('socket.io');
const yjsManager = require('./yjsManager');

const ROOM_PREFIX = 'doc:';

/**
 * Helper to build a consistent Socket.io room name for a document.
 */
function getRoomName(documentId) {
  return `${ROOM_PREFIX}${documentId}`;
}

/**
 * Attach Socket.io to an HTTP server and manage document rooms + Yjs CRDT sync.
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
        const prevRoom = getRoomName(socket.data.documentId);
        socket.leave(prevRoom);
        socket.to(prevRoom).emit('user-left', {
          documentId: socket.data.documentId,
          socketId: socket.id,
          user: socket.data.user || {},
        });
      }

      socket.data.documentId = cleanDocId;
      socket.data.user = {
        id: user.id || socket.id,
        name: user.name || 'Anonymous',
      };

      socket.join(room);

      // Hydrate Y.Doc from MongoDB if persisted state exists
      await yjsManager.loadYDocFromDB(cleanDocId);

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

      // Notify other clients in the room
      socket.to(room).emit('user-joined', {
        documentId: cleanDocId,
        socketId: socket.id,
        user: socket.data.user,
      });
    });

    /**
     * Yjs Sync Step 1: Client sends its state vector; server responds with missing updates (sync-step-2).
     * Payload: { documentId: string, stateVector: Uint8Array|Buffer|number[] }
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
     * Payload: { documentId: string, update: Uint8Array|Buffer|number[] }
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

        // Schedule debounced persistence to MongoDB
        yjsManager.schedulePersist(documentId);
      } catch (error) {
        socket.emit('socket-error', { message: error.message });
      }
    });

    /**
     * Explicitly flush and persist the current Y.Doc state to MongoDB.
     * Payload: { documentId?: string }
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
     * Explicitly leave a document room.
     * Payload: { documentId?: string }
     */
    socket.on('leave-document', async (payload = {}) => {
      const documentId = payload.documentId || socket.data.documentId;
      if (!documentId) return;

      const room = getRoomName(documentId);
      socket.leave(room);

      socket.to(room).emit('user-left', {
        documentId,
        socketId: socket.id,
        user: socket.data.user || {},
      });

      if (socket.data.documentId === documentId) {
        socket.data.documentId = null;
      }

      // Flush pending DB save when the last user leaves the room
      const roomSockets = io.sockets.adapter.rooms.get(room);
      if (!roomSockets || roomSockets.size === 0) {
        await yjsManager.flushPersist(documentId);
      }
    });

    /**
     * Notify document room members when a socket disconnects unexpectedly.
     */
    socket.on('disconnecting', () => {
      const documentId = socket.data.documentId;
      if (!documentId) return;

      const room = getRoomName(documentId);
      socket.to(room).emit('user-left', {
        documentId,
        socketId: socket.id,
        user: socket.data.user || {},
      });

      const roomSockets = io.sockets.adapter.rooms.get(room);
      if (roomSockets && roomSockets.size <= 1) {
        yjsManager.flushPersist(documentId);
      }
    });
  });

  return io;
}

module.exports = { setupSocketIO, getRoomName };

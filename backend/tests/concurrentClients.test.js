const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const Y = require('yjs');
const { io: Client } = require('socket.io-client');
const app = require('../src/app');
const { setupSocketIO } = require('../src/sockets/syncHandler');
const { clearYDoc, getOrCreateYDoc } = require('../src/sockets/yjsManager');
const { getPresenceState } = require('../src/sockets/presenceHandler');

function waitForEvent(socket, event) {
  return new Promise((resolve) => {
    socket.once(event, resolve);
  });
}

async function waitUntil(predicate, timeoutMs = 4000, intervalMs = 25) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out after ${timeoutMs}ms waiting for convergence`);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

describe('10-Concurrent-Client CRDT Convergence Test', () => {
  let server;
  let ioServer;
  let baseUrl;
  const docId = 'mid-review-10-clients';
  const CLIENT_COUNT = 10;

  before(async () => {
    clearYDoc(docId);
    server = http.createServer(app);
    ioServer = setupSocketIO(server);

    await new Promise((resolve) => {
      server.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    clearYDoc(docId);
    ioServer.close();
    await new Promise((resolve) => server.close(resolve));
  });

  it('converges identically across 10 concurrent clients without overwriting edits', async () => {
    const clients = [];

    // 1. Connect 10 clients and join the same document room
    for (let i = 0; i < CLIENT_COUNT; i++) {
      const socket = Client(baseUrl);
      const ydoc = new Y.Doc();

      socket.on('yjs-update', ({ update }) => {
        Y.applyUpdate(ydoc, new Uint8Array(update), 'remote');
      });

      clients.push({ index: i + 1, socket, ydoc });
    }

    await Promise.all(clients.map((c) => waitForEvent(c.socket, 'connect')));

    await Promise.all(
      clients.map(async (c) => {
        const syncPromise = waitForEvent(c.socket, 'yjs-sync-state');
        c.socket.emit('join-document', {
          documentId: docId,
          user: { id: `user-${c.index}`, name: `Engineer ${c.index}` },
        });
        const { update } = await syncPromise;
        Y.applyUpdate(c.ydoc, new Uint8Array(update), 'remote');
      })
    );

    // Verify all 10 users are registered in presence
    const presence = getPresenceState(docId);
    assert.equal(presence.activeUsers.length, CLIENT_COUNT);

    // 2. All 10 clients concurrently insert a distinct AST block at the same time
    const blockTypes = ['heading', 'paragraph', 'code', 'blockquote'];

    await Promise.all(
      clients.map((c) => {
        const prevVector = Y.encodeStateVector(c.ydoc);
        const type = blockTypes[c.index % blockTypes.length];

        c.ydoc.transact(() => {
          c.ydoc.getArray('blocks').insert(0, [
            {
              id: `blk-client-${c.index}`,
              type,
              content: `Concurrent edit from Engineer ${c.index}`,
              attributes: type === 'heading' ? { level: 2 } : {},
            },
          ]);
        });

        const delta = Y.encodeStateAsUpdate(c.ydoc, prevVector);
        c.socket.emit('yjs-update', {
          documentId: docId,
          update: Buffer.from(delta),
        });
      })
    );

    // 3. Wait for all 10 clients and the server Y.Doc to converge to 10 blocks
    const serverYDoc = getOrCreateYDoc(docId);
    await waitUntil(() => {
      if (serverYDoc.getArray('blocks').length !== CLIENT_COUNT) return false;
      return clients.every((c) => c.ydoc.getArray('blocks').length === CLIENT_COUNT);
    });

    // 4. Verify every client and server have identical blocks and zero lost edits
    const expectedBlocks = serverYDoc.getArray('blocks').toArray();
    assert.equal(expectedBlocks.length, CLIENT_COUNT);

    const expectedIds = new Set(expectedBlocks.map((b) => b.id));
    for (let i = 1; i <= CLIENT_COUNT; i++) {
      assert.ok(expectedIds.has(`blk-client-${i}`), `Missing block from Engineer ${i}`);
    }

    for (const c of clients) {
      assert.deepEqual(c.ydoc.getArray('blocks').toArray(), expectedBlocks);
      c.socket.disconnect();
    }
  });
});

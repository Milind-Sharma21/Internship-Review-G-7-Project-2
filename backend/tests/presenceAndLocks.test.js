const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { io: Client } = require('socket.io-client');
const app = require('../src/app');
const { setupSocketIO } = require('../src/sockets/syncHandler');

function waitForEvent(socket, event) {
  return new Promise((resolve) => {
    socket.once(event, resolve);
  });
}

describe('User Presence & Localized Block-Level Locking', () => {
  let server;
  let ioServer;
  let baseUrl;

  before(async () => {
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
    ioServer.close();
    await new Promise((resolve) => server.close(resolve));
  });

  it('tracks active users and broadcasts typing indicators', async () => {
    const docId = 'presence-doc-1';
    const client1 = Client(baseUrl);
    const client2 = Client(baseUrl);
    await Promise.all([waitForEvent(client1, 'connect'), waitForEvent(client2, 'connect')]);

    const p1 = waitForEvent(client1, 'presence-state');
    client1.emit('join-document', { documentId: docId, user: { id: 'u1', name: 'Alice' } });
    const state1 = await p1;
    assert.equal(state1.activeUsers.length, 1);

    const activeUsersUpdate = waitForEvent(client1, 'active-users');
    const p2 = waitForEvent(client2, 'presence-state');
    client2.emit('join-document', { documentId: docId, user: { id: 'u2', name: 'Bob' } });
    const [updatedList, state2] = await Promise.all([activeUsersUpdate, p2]);
    assert.equal(updatedList.activeUsers.length, 2);
    assert.equal(state2.activeUsers.length, 2);

    const typingPromise = waitForEvent(client1, 'user-typing');
    client2.emit('user-typing', { documentId: docId, blockId: 'blk-2', isTyping: true });
    const typing = await typingPromise;
    assert.equal(typing.user.name, 'Bob');
    assert.equal(typing.blockId, 'blk-2');
    assert.equal(typing.isTyping, true);

    client1.disconnect();
    client2.disconnect();
  });

  it('enforces block-level lock ownership and auto-releases locks on disconnect', async () => {
    const docId = 'lock-doc-1';
    const client1 = Client(baseUrl);
    const client2 = Client(baseUrl);
    await Promise.all([waitForEvent(client1, 'connect'), waitForEvent(client2, 'connect')]);

    const j1 = waitForEvent(client1, 'joined-document');
    const j2 = waitForEvent(client2, 'joined-document');
    client1.emit('join-document', { documentId: docId, user: { id: 'u1', name: 'Alice' } });
    client2.emit('join-document', { documentId: docId, user: { id: 'u2', name: 'Bob' } });
    await Promise.all([j1, j2]);

    // Client 1 locks blk-1
    const lock1Promise = waitForEvent(client2, 'block-locked');
    client1.emit('lock-block', { documentId: docId, blockId: 'blk-1' });
    const lock1 = await lock1Promise;
    assert.equal(lock1.blockId, 'blk-1');
    assert.equal(lock1.user.name, 'Alice');

    // Client 2 tries to lock blk-1 -> rejected
    const rejectPromise = waitForEvent(client2, 'block-lock-rejected');
    client2.emit('lock-block', { documentId: docId, blockId: 'blk-1' });
    const rejection = await rejectPromise;
    assert.equal(rejection.blockId, 'blk-1');
    assert.equal(rejection.lockedBy.user.name, 'Alice');

    // Client 1 unlocks blk-1 -> Client 2 can now lock it
    const unlockPromise = waitForEvent(client2, 'block-unlocked');
    client1.emit('unlock-block', { documentId: docId, blockId: 'blk-1' });
    const unlocked = await unlockPromise;
    assert.equal(unlocked.reason, 'manual');

    const lock2Promise = waitForEvent(client1, 'block-locked');
    client2.emit('lock-block', { documentId: docId, blockId: 'blk-1' });
    const lock2 = await lock2Promise;
    assert.equal(lock2.user.name, 'Bob');

    // Client 2 disconnects unexpectedly -> blk-1 auto-unlocks for Client 1
    const autoUnlockPromise = waitForEvent(client1, 'block-unlocked');
    client2.disconnect();
    const autoUnlocked = await autoUnlockPromise;
    assert.equal(autoUnlocked.blockId, 'blk-1');
    assert.equal(autoUnlocked.reason, 'disconnect');

    client1.disconnect();
  });
});

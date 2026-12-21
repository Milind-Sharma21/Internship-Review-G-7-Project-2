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

describe('Socket.io Document Room Lifecycle', () => {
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

  it('allows clients to join and leave a document room with notifications', async () => {
    const client1 = Client(baseUrl);
    const client2 = Client(baseUrl);

    await Promise.all([waitForEvent(client1, 'connect'), waitForEvent(client2, 'connect')]);

    // Client 1 joins doc-101
    const joined1Promise = waitForEvent(client1, 'joined-document');
    client1.emit('join-document', { documentId: 'doc-101', user: { id: 'u1', name: 'Alice' } });
    const joined1 = await joined1Promise;
    assert.equal(joined1.documentId, 'doc-101');
    assert.equal(joined1.room, 'doc:doc-101');

    // Client 2 joins doc-101 -> Client 1 should receive user-joined
    const userJoinedPromise = waitForEvent(client1, 'user-joined');
    const joined2Promise = waitForEvent(client2, 'joined-document');
    client2.emit('join-document', { documentId: 'doc-101', user: { id: 'u2', name: 'Bob' } });
    await joined2Promise;
    const joinedNotice = await userJoinedPromise;
    assert.equal(joinedNotice.user.name, 'Bob');

    // Client 2 leaves doc-101 -> Client 1 should receive user-left
    const userLeftPromise = waitForEvent(client1, 'user-left');
    client2.emit('leave-document', { documentId: 'doc-101' });
    const leftNotice = await userLeftPromise;
    assert.equal(leftNotice.user.name, 'Bob');

    client1.disconnect();
    client2.disconnect();
  });

  it('emits socket-error when joining without a valid documentId', async () => {
    const client = Client(baseUrl);
    await waitForEvent(client, 'connect');

    const errorPromise = waitForEvent(client, 'socket-error');
    client.emit('join-document', { documentId: '' });
    const err = await errorPromise;
    assert.match(err.message, /Valid documentId is required/);

    client.disconnect();
  });
});

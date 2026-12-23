const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const Y = require('yjs');
const { io: Client } = require('socket.io-client');
const app = require('../src/app');
const { setupSocketIO } = require('../src/sockets/syncHandler');
const { clearYDoc, getOrCreateYDoc } = require('../src/sockets/yjsManager');

function waitForEvent(socket, event) {
  return new Promise((resolve) => {
    socket.once(event, resolve);
  });
}

describe('Yjs CRDT Synchronization Engine', () => {
  let server;
  let ioServer;
  let baseUrl;
  const docId = 'yjs-sync-doc-1';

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

  beforeEach(() => {
    clearYDoc(docId);
  });

  after(async () => {
    clearYDoc(docId);
    ioServer.close();
    await new Promise((resolve) => server.close(resolve));
  });

  it('merges concurrent edits from two clients without overwriting', async () => {
    const client1 = Client(baseUrl);
    const client2 = Client(baseUrl);
    const ydoc1 = new Y.Doc();
    const ydoc2 = new Y.Doc();

    await Promise.all([waitForEvent(client1, 'connect'), waitForEvent(client2, 'connect')]);

    // Both clients join the document and receive initial empty state
    const sync1 = waitForEvent(client1, 'yjs-sync-state');
    const sync2 = waitForEvent(client2, 'yjs-sync-state');
    client1.emit('join-document', { documentId: docId, user: { id: 'u1', name: 'Alice' } });
    client2.emit('join-document', { documentId: docId, user: { id: 'u2', name: 'Bob' } });
    await Promise.all([sync1, sync2]);

    // Listen for incoming CRDT updates on both clients
    const client1GetsUpdate = waitForEvent(client1, 'yjs-update');
    const client2GetsUpdate = waitForEvent(client2, 'yjs-update');

    // Client 1 adds a paragraph; Client 2 concurrently adds a code block
    const blocks1 = ydoc1.getArray('blocks');
    const blocks2 = ydoc2.getArray('blocks');

    const update1 = Y.encodeStateAsUpdate(ydoc1);
    ydoc1.transact(() => {
      blocks1.insert(0, [{ id: 'p-1', type: 'paragraph', content: 'Intro paragraph by Alice' }]);
    });
    const delta1 = Y.encodeStateAsUpdate(ydoc1, Y.encodeStateVectorFromUpdate(update1));

    const update2 = Y.encodeStateAsUpdate(ydoc2);
    ydoc2.transact(() => {
      blocks2.insert(0, [{ id: 'c-1', type: 'code', content: 'console.log("Bob");' }]);
    });
    const delta2 = Y.encodeStateAsUpdate(ydoc2, Y.encodeStateVectorFromUpdate(update2));

    client1.emit('yjs-update', { documentId: docId, update: Buffer.from(delta1) });
    client2.emit('yjs-update', { documentId: docId, update: Buffer.from(delta2) });

    const [msgTo1, msgTo2] = await Promise.all([client1GetsUpdate, client2GetsUpdate]);
    Y.applyUpdate(ydoc1, new Uint8Array(msgTo1.update));
    Y.applyUpdate(ydoc2, new Uint8Array(msgTo2.update));

    const arr1 = ydoc1.getArray('blocks').toArray();
    const arr2 = ydoc2.getArray('blocks').toArray();
    const serverArr = getOrCreateYDoc(docId).getArray('blocks').toArray();

    assert.equal(arr1.length, 2);
    assert.deepEqual(arr1, arr2);
    assert.deepEqual(arr1, serverArr);

    client1.disconnect();
    client2.disconnect();
  });

  it('syncs full state to a late-joining client via yjs-sync-state and sync-step-1/2', async () => {
    const client1 = Client(baseUrl);
    const ydoc1 = new Y.Doc();
    await waitForEvent(client1, 'connect');

    const sync1 = waitForEvent(client1, 'yjs-sync-state');
    client1.emit('join-document', { documentId: docId, user: { id: 'u1', name: 'Alice' } });
    await sync1;

    ydoc1.getArray('blocks').insert(0, [{ id: 'h-1', type: 'heading', content: 'Architecture' }]);
    client1.emit('yjs-update', {
      documentId: docId,
      update: Buffer.from(Y.encodeStateAsUpdate(ydoc1)),
    });

    // Small pause to ensure server applied update before late client joins
    await new Promise((r) => setTimeout(r, 50));

    const lateClient = Client(baseUrl);
    const lateDoc = new Y.Doc();
    await waitForEvent(lateClient, 'connect');

    const initialSyncPromise = waitForEvent(lateClient, 'yjs-sync-state');
    lateClient.emit('join-document', { documentId: docId, user: { id: 'u3', name: 'Charlie' } });
    const initialSync = await initialSyncPromise;

    Y.applyUpdate(lateDoc, new Uint8Array(initialSync.update));
    assert.equal(lateDoc.getArray('blocks').toArray().length, 1);
    assert.equal(lateDoc.getArray('blocks').toArray()[0].content, 'Architecture');

    // Also verify sync-step-1 -> sync-step-2 protocol
    const freshDoc = new Y.Doc();
    const step2Promise = waitForEvent(lateClient, 'sync-step-2');
    lateClient.emit('sync-step-1', {
      documentId: docId,
      stateVector: Buffer.from(Y.encodeStateVector(freshDoc)),
    });
    const step2 = await step2Promise;
    Y.applyUpdate(freshDoc, new Uint8Array(step2.update));
    assert.equal(freshDoc.getArray('blocks').toArray()[0].content, 'Architecture');

    client1.disconnect();
    lateClient.disconnect();
  });

  it('emits socket-error on invalid yjs-update payload', async () => {
    const client = Client(baseUrl);
    await waitForEvent(client, 'connect');

    const errPromise = waitForEvent(client, 'socket-error');
    client.emit('yjs-update', { documentId: docId });
    const err = await errPromise;
    assert.match(err.message, /documentId and update are required/);

    client.disconnect();
  });
});

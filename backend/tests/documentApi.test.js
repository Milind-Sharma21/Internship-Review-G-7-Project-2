const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const app = require('../src/app');
const { Document, validateASTNode } = require('../src/models/Document');

describe('Document Creation & Retrieval APIs', () => {
  let server;
  let baseUrl;
  const store = new Map();

  // Save original Mongoose methods so we can restore them after tests
  const origSave = Document.prototype.save;
  const origFind = Document.find;
  const origFindById = Document.findById;
  const origFindByIdAndDelete = Document.findByIdAndDelete;

  before(async () => {
    // Stub Mongoose persistence with an in-memory store for offline testing
    Document.prototype.save = async function () {
      await this.validate();
      validateASTNode(this.content);
      const now = new Date();
      if (!this.createdAt) this.createdAt = now;
      this.updatedAt = now;
      store.set(this._id.toString(), this);
      return this;
    };

    Document.find = () => {
      const list = Array.from(store.values()).map((doc) => ({
        _id: doc._id,
        title: doc.title,
        version: doc.version,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      }));
      return {
        select: () => ({
          sort: async () => list.reverse(),
        }),
      };
    };

    Document.findById = (id) => ({
      select: async () => store.get(id.toString()) || null,
    });

    Document.findByIdAndDelete = async (id) => {
      const key = id.toString();
      const doc = store.get(key) || null;
      if (doc) store.delete(key);
      return doc;
    };

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  beforeEach(() => {
    store.clear();
  });

  after(async () => {
    Document.prototype.save = origSave;
    Document.find = origFind;
    Document.findById = origFindById;
    Document.findByIdAndDelete = origFindByIdAndDelete;
    await new Promise((resolve) => server.close(resolve));
  });

  it('POST /api/documents creates a document with default AST', async () => {
    const res = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Design Spec' }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.message, 'Document created');
    assert.equal(body.document.title, 'Design Spec');
    assert.equal(body.document.content.type, 'document');
    assert.equal(body.document.yjsState, undefined);
  });

  it('POST /api/documents rejects invalid AST node type with 400', async () => {
    const res = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Bad AST',
        content: {
          id: 'root',
          type: 'document',
          children: [{ id: 'b1', type: 'invalid_type', content: 'oops' }],
        },
      }),
    });

    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /Invalid AST node type/);
  });

  it('GET /api/documents lists created documents', async () => {
    await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Doc One' }),
    });

    const res = await fetch(`${baseUrl}/api/documents`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.count, 1);
    assert.equal(body.documents[0].title, 'Doc One');
  });

  it('GET /api/documents/:id returns document, 400 for bad ID, and 404 for missing ID', async () => {
    const createRes = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Fetch Me' }),
    });
    const { document } = await createRes.json();

    const getRes = await fetch(`${baseUrl}/api/documents/${document._id}`);
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.document.title, 'Fetch Me');

    const badRes = await fetch(`${baseUrl}/api/documents/not-an-object-id`);
    assert.equal(badRes.status, 400);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingRes = await fetch(`${baseUrl}/api/documents/${missingId}`);
    assert.equal(missingRes.status, 404);
  });

  it('PUT /api/documents/:id updates title/AST and increments version', async () => {
    const createRes = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Draft v1' }),
    });
    const { document } = await createRes.json();

    const updateRes = await fetch(`${baseUrl}/api/documents/${document._id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Final Spec',
        content: {
          id: 'root',
          type: 'document',
          children: [{ id: 'p-1', type: 'paragraph', content: 'Updated text' }],
        },
      }),
    });

    assert.equal(updateRes.status, 200);
    const body = await updateRes.json();
    assert.equal(body.document.title, 'Final Spec');
    assert.equal(body.document.version, 2);
    assert.equal(body.document.content.children[0].content, 'Updated text');
  });

  it('PATCH /api/documents/:id/blocks/:blockId updates a specific block and validates AST', async () => {
    const createRes = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Block Doc',
        content: {
          id: 'root',
          type: 'document',
          children: [
            { id: 'blk-1', type: 'heading', attributes: { level: 1 }, content: 'Old Heading' },
            { id: 'blk-2', type: 'paragraph', content: 'Initial paragraph' },
          ],
        },
      }),
    });
    const { document } = await createRes.json();

    const patchRes = await fetch(`${baseUrl}/api/documents/${document._id}/blocks/blk-2`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Edited paragraph' }),
    });
    assert.equal(patchRes.status, 200);
    const patchBody = await patchRes.json();
    assert.equal(patchBody.block.content, 'Edited paragraph');
    assert.equal(patchBody.document.version, 2);

    const missingBlockRes = await fetch(`${baseUrl}/api/documents/${document._id}/blocks/blk-999`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Nope' }),
    });
    assert.equal(missingBlockRes.status, 404);
  });

  it('DELETE /api/documents/:id deletes a document and returns 404 if already deleted', async () => {
    const createRes = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'To Delete' }),
    });
    const { document } = await createRes.json();

    const delRes = await fetch(`${baseUrl}/api/documents/${document._id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);

    const secondDelRes = await fetch(`${baseUrl}/api/documents/${document._id}`, {
      method: 'DELETE',
    });
    assert.equal(secondDelRes.status, 404);
  });
});

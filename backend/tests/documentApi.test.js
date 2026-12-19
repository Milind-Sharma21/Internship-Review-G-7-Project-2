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
});

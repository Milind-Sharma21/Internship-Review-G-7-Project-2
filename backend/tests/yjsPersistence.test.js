const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Y = require('yjs');
const { Document, validateASTNode } = require('../src/models/Document');
const {
  getOrCreateYDoc,
  saveYDocToDB,
  loadYDocFromDB,
  clearYDoc,
} = require('../src/sockets/yjsManager');

describe('Yjs State Persistence & AST Snapshot Sync', () => {
  const store = new Map();
  const origFindById = Document.findById;
  const origSave = Document.prototype.save;
  let docId;

  before(() => {
    Document.findById = async (id) => store.get(id.toString()) || null;
    Document.prototype.save = async function () {
      await this.validate();
      validateASTNode(this.content);
      store.set(this._id.toString(), this);
      return this;
    };
  });

  beforeEach(async () => {
    store.clear();
    const doc = new Document({ title: 'Persistent Doc' });
    await doc.save();
    docId = doc._id.toString();
    clearYDoc(docId);
  });

  after(() => {
    clearYDoc(docId);
    Document.findById = origFindById;
    Document.prototype.save = origSave;
  });

  it('saves Yjs binary state and AST block snapshot, then restores after memory clear', async () => {
    // Simulate collaborative edits in memory
    const ydoc = getOrCreateYDoc(docId);
    ydoc.getArray('blocks').insert(0, [
      { id: 'h-1', type: 'heading', attributes: { level: 1 }, content: 'Saved Title' },
      { id: 'p-1', type: 'paragraph', content: 'Persisted paragraph content' },
    ]);

    const saved = await saveYDocToDB(docId, { force: true });
    assert.equal(saved, true);

    const dbDoc = store.get(docId);
    assert.ok(Buffer.isBuffer(dbDoc.yjsState));
    assert.equal(dbDoc.version, 2);
    assert.equal(dbDoc.content.children.length, 2);
    assert.equal(dbDoc.content.children[1].content, 'Persisted paragraph content');

    // Simulate server restart by clearing in-memory Y.Doc
    clearYDoc(docId);

    // Reload from DB and verify Yjs blocks are restored
    const restoredYDoc = await loadYDocFromDB(docId, { force: true });
    const restoredBlocks = restoredYDoc.getArray('blocks').toArray();
    assert.equal(restoredBlocks.length, 2);
    assert.equal(restoredBlocks[0].content, 'Saved Title');
    assert.equal(restoredBlocks[1].content, 'Persisted paragraph content');
  });

  it('skips persistence gracefully for non-ObjectId room IDs', async () => {
    const saved = await saveYDocToDB('non-mongo-room-id', { force: true });
    assert.equal(saved, false);

    const ydoc = await loadYDocFromDB('non-mongo-room-id', { force: true });
    assert.ok(ydoc instanceof Y.Doc);
    clearYDoc('non-mongo-room-id');
  });
});

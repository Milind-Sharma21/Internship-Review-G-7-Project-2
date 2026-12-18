const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { Document, validateASTNode } = require('../src/models/Document');

describe('Document & ASTNode Schema Validation', () => {
  it('validates a valid nested AST document and sets parentId relationships', async () => {
    const doc = new Document({
      title: 'SyncDoc Spec',
      content: {
        id: 'root',
        type: 'document',
        children: [
          {
            id: 'blk-1',
            type: 'heading',
            attributes: { level: 1 },
            content: 'Overview',
          },
          {
            id: 'blk-2',
            type: 'list',
            attributes: { ordered: false },
            children: [
              { id: 'blk-2a', type: 'list_item', content: 'CRDT sync' },
              { id: 'blk-2b', type: 'list_item', content: 'AST blocks' },
            ],
          },
          {
            id: 'blk-3',
            type: 'code',
            attributes: { language: 'js' },
            content: 'console.log("hello");',
          },
        ],
      },
    });

    await doc.validate();
    validateASTNode(doc.content);

    assert.equal(doc.content.parentId, null);
    assert.equal(doc.content.children[0].parentId, 'root');
    assert.equal(doc.content.children[1].children[0].parentId, 'blk-2');
  });

  it('rejects duplicate AST node IDs', () => {
    const ast = {
      id: 'root',
      type: 'document',
      children: [
        { id: 'dup-1', type: 'paragraph', content: 'First' },
        { id: 'dup-1', type: 'paragraph', content: 'Second' },
      ],
    };

    assert.throws(() => validateASTNode(ast), /Duplicate AST node id/);
  });

  it('rejects invalid heading level outside 1..6', () => {
    const ast = {
      id: 'root',
      type: 'document',
      children: [
        { id: 'h-bad', type: 'heading', attributes: { level: 7 }, content: 'Too deep' },
      ],
    };

    assert.throws(() => validateASTNode(ast), /level must be an integer between 1 and 6/);
  });

  it('rejects list_item outside a list and non-list_item inside a list', () => {
    const orphanItem = {
      id: 'root',
      type: 'document',
      children: [{ id: 'li-1', type: 'list_item', content: 'Orphan' }],
    };

    assert.throws(() => validateASTNode(orphanItem), /must be a direct child of a "list" node/);

    const badListChild = {
      id: 'root',
      type: 'document',
      children: [
        {
          id: 'list-1',
          type: 'list',
          children: [{ id: 'p-1', type: 'paragraph', content: 'Not a list item' }],
        },
      ],
    };

    assert.throws(() => validateASTNode(badListChild), /can only contain "list_item" children/);
  });

  it('rejects invalid node type in Mongoose schema validation', async () => {
    const doc = new Document({
      title: 'Invalid Type Doc',
      content: {
        id: 'root',
        type: 'document',
        children: [{ id: 'bad-1', type: 'video_embed', content: 'nope' }],
      },
    });

    await assert.rejects(() => doc.validate(), /Invalid AST node type/);
  });
});

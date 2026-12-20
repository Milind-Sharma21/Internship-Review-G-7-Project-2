const mongoose = require('mongoose');
const { Document } = require('../models/Document');

/**
 * Strip raw binary Yjs state before sending a document in REST responses.
 */
function toPublicDocument(doc) {
  const result = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete result.yjsState;
  return result;
}

/**
 * Check if an error comes from Mongoose or AST validation.
 */
function isValidationError(error) {
  return (
    error.name === 'ValidationError' ||
    error.message.includes('AST') ||
    error.message.includes('node') ||
    error.message.includes('level') ||
    error.message.includes('list') ||
    error.message.includes('Root')
  );
}

/**
 * Recursively find an AST block by its `id`.
 */
function findBlockById(node, blockId) {
  if (!node) return null;
  if (node.id === blockId) return node;

  const children = Array.isArray(node.children) ? node.children : [];
  for (const child of children) {
    const found = findBlockById(child, blockId);
    if (found) return found;
  }
  return null;
}

/**
 * POST /api/documents
 * Create a new SyncDoc document with optional title and initial AST content.
 */
async function createDocument(req, res, next) {
  try {
    const { title, content } = req.body || {};

    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
      return res.status(400).json({ error: 'Title must be a non-empty string' });
    }

    const docData = {};
    if (title !== undefined) docData.title = title.trim();
    if (content !== undefined) docData.content = content;

    const document = new Document(docData);
    await document.save();

    return res.status(201).json({
      message: 'Document created',
      document: toPublicDocument(document),
    });
  } catch (error) {
    if (isValidationError(error)) {
      return res.status(400).json({ error: error.message });
    }
    return next(error);
  }
}

/**
 * GET /api/documents
 * List all documents (metadata only, sorted by most recently updated).
 */
async function getAllDocuments(req, res, next) {
  try {
    const documents = await Document.find()
      .select('_id title version createdAt updatedAt')
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      count: documents.length,
      documents,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/documents/:id
 * Retrieve a single document and its full AST content by ID.
 */
async function getDocumentById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }

    const document = await Document.findById(id).select('-yjsState');

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    return res.status(200).json({ document });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/documents/:id
 * Update a document's title and/or full AST content.
 */
async function updateDocument(req, res, next) {
  try {
    const { id } = req.params;
    const { title, content } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }

    if (title === undefined && content === undefined) {
      return res.status(400).json({ error: 'Provide title or content to update' });
    }

    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
      return res.status(400).json({ error: 'Title must be a non-empty string' });
    }

    const document = await Document.findById(id).select('-yjsState');
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (title !== undefined) document.title = title.trim();
    if (content !== undefined) document.content = content;
    document.version += 1;

    await document.save();

    return res.status(200).json({
      message: 'Document updated',
      document: toPublicDocument(document),
    });
  } catch (error) {
    if (isValidationError(error)) {
      return res.status(400).json({ error: error.message });
    }
    return next(error);
  }
}

/**
 * PATCH /api/documents/:id/blocks/:blockId
 * Update a specific AST block inside a document by blockId.
 */
async function updateBlock(req, res, next) {
  try {
    const { id, blockId } = req.params;
    const { type, content, attributes, children } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }

    if (
      type === undefined &&
      content === undefined &&
      attributes === undefined &&
      children === undefined
    ) {
      return res.status(400).json({ error: 'Provide at least one block field to update' });
    }

    const document = await Document.findById(id).select('-yjsState');
    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const block = findBlockById(document.content, blockId);
    if (!block) {
      return res.status(404).json({ error: 'Block not found' });
    }

    if (type !== undefined) block.type = type;
    if (content !== undefined) block.content = content;
    if (attributes !== undefined) block.attributes = attributes;
    if (children !== undefined) block.children = children;

    document.markModified('content');
    document.version += 1;
    await document.save();

    return res.status(200).json({
      message: 'Block updated',
      block,
      document: toPublicDocument(document),
    });
  } catch (error) {
    if (isValidationError(error)) {
      return res.status(400).json({ error: error.message });
    }
    return next(error);
  }
}

/**
 * DELETE /api/documents/:id
 * Delete a document by ID.
 */
async function deleteDocument(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid document ID' });
    }

    const deleted = await Document.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Document not found' });
    }

    return res.status(200).json({
      message: 'Document deleted',
      id,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createDocument,
  getAllDocuments,
  getDocumentById,
  updateDocument,
  updateBlock,
  deleteDocument,
};

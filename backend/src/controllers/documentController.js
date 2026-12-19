const mongoose = require('mongoose');
const { Document } = require('../models/Document');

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

    const result = document.toObject();
    delete result.yjsState;

    return res.status(201).json({
      message: 'Document created',
      document: result,
    });
  } catch (error) {
    if (error.name === 'ValidationError' || error.message.includes('AST') || error.message.includes('node')) {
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

module.exports = {
  createDocument,
  getAllDocuments,
  getDocumentById,
};

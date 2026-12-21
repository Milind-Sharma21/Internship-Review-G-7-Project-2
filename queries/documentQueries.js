const Document = require("../models/Document");

async function createDocument({ title, ownerId, initialAst }) {
  return Document.create({
    title,
    ownerId,
    currentAst: initialAst || { type: "Document", children: [] },
    version: 1,
  });
}

async function getDocumentById(documentId) {
  return Document.findById(documentId).lean();
}

async function listActiveDocumentsByOwner(ownerId) {
  return Document.find({ ownerId, isArchived: false })
    .sort({ updatedAt: -1 })
    .lean();
}

module.exports = {
  createDocument,
  getDocumentById,
  listActiveDocumentsByOwner,
};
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

async function updateDocumentTitle(documentId, title) {
  return Document.findByIdAndUpdate(
    documentId,
    { $set: { title } },
    { new: true, runValidators: true }
  ).lean();
}

async function archiveDocument(documentId) {
  return Document.findByIdAndUpdate(
    documentId,
    { $set: { isArchived: true } },
    { new: true }
  ).lean();
}

async function updateDocumentAst(documentId, expectedVersion, newAst) {
  return Document.findOneAndUpdate(
    { _id: documentId, version: expectedVersion, isArchived: false },
    {
      $set: { currentAst: newAst },
      $inc: { version: 1 },
    },
    { new: true, runValidators: true }
  ).lean();
}

module.exports = {
  createDocument,
  getDocumentById,
  listActiveDocumentsByOwner,
  updateDocumentTitle,
  archiveDocument,
  updateDocumentAst,
};
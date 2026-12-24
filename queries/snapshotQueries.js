const DocumentSnapshot = require("../models/DocumentSnapshot");
const Document = require("../models/Document");

async function createSnapshot({ documentId, version, astSnapshot, createdBy }) {
  return DocumentSnapshot.create({
    documentId,
    version,
    astSnapshot,
    createdBy,
  });
}

async function getLatestSnapshot(documentId) {
  return DocumentSnapshot.findOne({ documentId })
    .sort({ version: -1 })
    .lean();
}

async function getSnapshotByVersion(documentId, version) {
  return DocumentSnapshot.findOne({ documentId, version }).lean();
}

async function listSnapshotsByDocument(documentId) {
  return DocumentSnapshot.find({ documentId })
    .sort({ version: -1 })
    .select("version createdBy createdAt")
    .lean();
}

async function restoreDocumentFromSnapshot(documentId, targetVersion) {
  const snapshot = await DocumentSnapshot.findOne({
    documentId,
    version: targetVersion,
  }).lean();

  if (!snapshot) {
    return null;
  }

  return Document.findOneAndUpdate(
    { _id: documentId, isArchived: false },
    {
      $set: { currentAst: snapshot.astSnapshot },
      $inc: { version: 1 },
    },
    { new: true, runValidators: true }
  ).lean();
}

module.exports = {
  createSnapshot,
  getLatestSnapshot,
  getSnapshotByVersion,
  listSnapshotsByDocument,
  restoreDocumentFromSnapshot,
};
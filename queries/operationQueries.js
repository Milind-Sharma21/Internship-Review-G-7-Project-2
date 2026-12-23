const DocumentOperation = require("../models/DocumentOperation");

async function logOperation({
  documentId,
  authorId,
  baseVersion,
  targetVersion,
  operationType,
  astPatch,
  conflictStatus = "clean",
}) {
  return DocumentOperation.create({
    documentId,
    authorId,
    baseVersion,
    targetVersion,
    operationType,
    astPatch,
    conflictStatus,
  });
}

async function getOperationsBetweenVersions(documentId, fromVersion, toVersion) {
  return DocumentOperation.find({
    documentId,
    baseVersion: { $gte: fromVersion },
    targetVersion: { $lte: toVersion },
  })
    .sort({ targetVersion: 1, createdAt: 1 })
    .lean();
}

async function updateConflictStatus(operationId, conflictStatus) {
  return DocumentOperation.findByIdAndUpdate(
    operationId,
    { $set: { conflictStatus } },
    { new: true, runValidators: true }
  ).lean();
}

async function listOperationsByDocument(documentId, limit = 20) {
  return DocumentOperation.find({ documentId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}

module.exports = {
  logOperation,
  getOperationsBetweenVersions,
  updateConflictStatus,
  listOperationsByDocument,
};
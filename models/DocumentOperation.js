const mongoose = require("mongoose");

const documentOperationSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    baseVersion: {
      type: Number,
      required: true,
    },
    targetVersion: {
      type: Number,
      required: true,
    },
    operationType: {
      type: String,
      enum: ["INSERT_NODE", "UPDATE_NODE", "DELETE_NODE", "MOVE_NODE"],
      required: true,
    },
    astPatch: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    conflictStatus: {
      type: String,
      enum: ["clean", "auto_resolved", "manual_review"],
      default: "clean",
    },
  },
  { timestamps: true }
);
documentOperationSchema.index({ documentId: 1, baseVersion: 1, targetVersion: 1 });
documentOperationSchema.index({ documentId: 1, createdAt: -1 });
module.exports = mongoose.model("DocumentOperation", documentOperationSchema);
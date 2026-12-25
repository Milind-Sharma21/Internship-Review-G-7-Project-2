const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    currentAst: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: { type: "Document", children: [] },
    },
    version: { type: Number, required: true, default: 1, min: 1 },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);
documentSchema.index({ ownerId: 1, isArchived: 1, updatedAt: -1 });
module.exports = mongoose.model("Document", documentSchema);
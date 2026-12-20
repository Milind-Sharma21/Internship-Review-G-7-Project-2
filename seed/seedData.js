require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");
const Document = require("../models/Document");
const DocumentOperation = require("../models/DocumentOperation");
const DocumentSnapshot = require("../models/DocumentSnapshot");

async function seedDatabase() {
  await connectDB();

  // Purana test data saaf karein
  await Promise.all([
    User.deleteMany({}),
    Document.deleteMany({}),
    DocumentOperation.deleteMany({}),
    DocumentSnapshot.deleteMany({}),
  ]);

  // 1. Sample User banayein
  const user = await User.create({
    name: "Milind Sharma",
    email: "milind@syncdoc.dev",
    passwordHash: "hashed_sample_password",
    role: "admin",
  });

  // 2. Sample AST Document banayein
  const sampleAst = {
    type: "Document",
    children: [
      { id: "node-1", type: "Heading", level: 1, text: "SyncDoc Architecture" },
      { id: "node-2", type: "Paragraph", text: "AST conflict resolution test." },
    ],
  };

  const doc = await Document.create({
    title: "Project Design Spec",
    ownerId: user._id,
    currentAst: sampleAst,
    version: 2,
  });

  // 3. Sample Operation Log banayein
  await DocumentOperation.create({
    documentId: doc._id,
    authorId: user._id,
    baseVersion: 1,
    targetVersion: 2,
    operationType: "INSERT_NODE",
    astPatch: { id: "node-2", type: "Paragraph", text: "AST conflict resolution test." },
    conflictStatus: "clean",
  });

  // 4. Sample Snapshot banayein
  await DocumentSnapshot.create({
    documentId: doc._id,
    version: 1,
    astSnapshot: { type: "Document", children: [sampleAst.children[0]] },
    createdBy: user._id,
  });

  console.log("Sample SyncDoc data seeded successfully!");
  await mongoose.disconnect();
}

seedDatabase().catch((err) => {
  console.error(err);
  process.exit(1);
});
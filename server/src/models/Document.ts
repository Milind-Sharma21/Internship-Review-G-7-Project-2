import { Schema, model } from 'mongoose';
import { NODE_KINDS, validateAndLink } from './ast';
import type { AstNode } from './ast';

export interface DocumentAttrs {
  title: string;
  blocks: AstNode[];
  createdAt?: Date;
  updatedAt?: Date;
}

// Schema for one block
const NodeSchema = new Schema<AstNode>(
  {
    nodeId: { type: String, required: true },
    kind: { type: String, enum: NODE_KINDS, required: true },
    text: { type: String, default: '' },
    level: { type: Number, min: 1, max: 6 },
    language: { type: String },
    parentId: { type: String, default: null },
    order: { type: Number, default: 0 },
  },
  { _id: false },
);

// A block can contain blocks of the same shape
NodeSchema.add({ children: [NodeSchema] });

// Schema for the whole document
const DocumentSchema = new Schema<DocumentAttrs>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    blocks: { type: [NodeSchema], default: [] },
  },
  { timestamps: true },
);

// Runs automatically every time a document is saved.
// If the tree is invalid, throwing an error stops the save.
DocumentSchema.pre('save', function () {
  const issues = validateAndLink(this.blocks as unknown as AstNode[]);
  if (issues.length > 0) {
    const summary = issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ');
    throw new Error(`Invalid document tree: ${summary}`);
  }
});

export const DocumentModel = model<DocumentAttrs>('Document', DocumentSchema);
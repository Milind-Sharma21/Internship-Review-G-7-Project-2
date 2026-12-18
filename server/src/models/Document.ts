import { Schema, model } from 'mongoose';
import { NODE_KINDS } from './ast';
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

// Makes the schema recursive: a block can contain blocks of the same shape
NodeSchema.add({ children: [NodeSchema] });

// Schema for the whole document
const DocumentSchema = new Schema<DocumentAttrs>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    blocks: { type: [NodeSchema], default: [] },
  },
  { timestamps: true },
);

export const DocumentModel = model<DocumentAttrs>('Document', DocumentSchema);
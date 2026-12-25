import { Router } from 'express';
import mongoose from 'mongoose';
import type { HydratedDocument } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { parseMarkdown } from '../markdown/parseMarkdown';
import { DocumentModel } from '../models/Document';
import type { DocumentAttrs } from '../models/Document';
import type { AstNode } from '../models/ast';
import { asyncHandler, readString } from '../utils/http';

export const documentsRouter = Router();

// Blocks every new document starts with
function starterBlocks(): AstNode[] {
  return [
    { nodeId: randomUUID(), kind: 'heading', level: 1, text: 'Untitled specification', children: [] },
    { nodeId: randomUUID(), kind: 'paragraph', text: 'Start typing here...', children: [] },
    { nodeId: randomUUID(), kind: 'code', language: 'ts', text: 'console.log("hello SyncDoc");', children: [] },
  ];
}

// Turns a database document into the JSON we send to the browser
function serialize(doc: HydratedDocument<DocumentAttrs>) {
  return {
    id: String(doc._id),
    title: doc.title,
    blocks: doc.toObject().blocks,
    updatedAt: doc.updatedAt,
  };
}

// GET /api/documents  -> list all documents
documentsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const docs = await DocumentModel.find({}, { title: 1, updatedAt: 1 })
      .sort({ updatedAt: -1 })
      .lean();
    res.json(
      docs.map((d) => ({ id: String(d._id), title: d.title, updatedAt: d.updatedAt })),
    );
  }),
);

// POST /api/documents  -> create a document  (body: { "title": "..." })
documentsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body: unknown = req.body;
    const title = readString(body, 'title')?.trim();
    if (!title) {
      res.status(400).json({ error: 'title is required' });
      return;
    }
    const doc = await DocumentModel.create({ title, blocks: starterBlocks() });
    res.status(201).json(serialize(doc));
  }),
);

// POST /api/documents/import-markdown  -> create a document from Markdown text
// body: { "title": "...", "markdown": "# Heading ..." }
documentsRouter.post(
  '/import-markdown',
  asyncHandler(async (req, res) => {
    const body: unknown = req.body;
    const title = readString(body, 'title')?.trim();
    const markdown = readString(body, 'markdown');
    if (!title || markdown === null || markdown.trim() === '') {
      res.status(400).json({ error: 'title and markdown are required' });
      return;
    }
    const doc = await DocumentModel.create({ title, blocks: parseMarkdown(markdown) });
    res.status(201).json(serialize(doc));
  }),
);

// GET /api/documents/:id  -> read one document
documentsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ error: 'invalid id' });
      return;
    }
    const doc = await DocumentModel.findById(id);
    if (!doc) {
      res.status(404).json({ error: 'not found' });
      return;
    }
    res.json(serialize(doc));
  }),
);

// DELETE /api/documents/:id  -> delete a document
documentsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ error: 'invalid id' });
      return;
    }
    await DocumentModel.findByIdAndDelete(id);
    res.status(204).end();
  }),
);
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { connectDb } from '../db';
import { DocumentModel } from '../models/Document';
import type { AstNode } from '../models/ast';

async function main(): Promise<void> {
  await connectDb();

  const blocks: AstNode[] = [
    { nodeId: randomUUID(), kind: 'heading', level: 1, text: 'Project plan', children: [] },
    { nodeId: randomUUID(), kind: 'paragraph', text: 'This is the intro.', children: [] },
    { nodeId: randomUUID(), kind: 'code', language: 'ts', text: 'console.log(1);', children: [] },
    {
      nodeId: randomUUID(),
      kind: 'bulletList',
      text: '',
      children: [
        { nodeId: randomUUID(), kind: 'listItem', text: 'first point', children: [] },
        { nodeId: randomUUID(), kind: 'listItem', text: 'second point', children: [] },
      ],
    },
  ];

  const doc = await DocumentModel.create({ title: 'Sample spec', blocks });
  console.log('Saved document with id:', String(doc._id));

  await mongoose.disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
import mongoose from 'mongoose';
import { connectDb } from '../db';
import { parseMarkdown } from '../markdown/parseMarkdown';
import { DocumentModel } from '../models/Document';

const fence = '`'.repeat(3);

const markdown = [
  '# SyncDoc design notes',
  '',
  'SyncDoc merges edits from many people.',
  '',
  '## Goals',
  '',
  '- no lost edits',
  '- live presence',
  '- safe export',
  '',
  '> Two users can type at the same time.',
  '',
  `${fence}ts`,
  'const sum = 1 + 2;',
  fence,
].join('\n');

async function main(): Promise<void> {
  await connectDb();

  console.log('----- Markdown input -----');
  console.log(markdown);

  const blocks = parseMarkdown(markdown);
  console.log('\n----- JSON output (' + blocks.length + ' blocks) -----');
  console.log(JSON.stringify(blocks, null, 2));

  const doc = await DocumentModel.create({ title: 'Imported from Markdown', blocks });
  console.log('\nSaved document with id:', String(doc._id));

  await mongoose.disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
import * as Y from 'yjs';
import type { BlockKind } from '../types';

// The name of the list that holds all blocks inside the Yjs document
export const BLOCKS_KEY = 'blocks';

// Returns the shared array of blocks
export function getBlocks(doc: Y.Doc): Y.Array<Y.Map<unknown>> {
  return doc.getArray<Y.Map<unknown>>(BLOCKS_KEY);
}

// Creates a new empty block (used by the toolbar buttons)
export function createYBlock(kind: BlockKind, text = ''): Y.Map<unknown> {
  const block = new Y.Map<unknown>();
  block.set('nodeId', crypto.randomUUID());
  block.set('kind', kind);
  if (kind === 'heading') block.set('level', 1);
  if (kind === 'code') block.set('language', 'ts');
  block.set('text', new Y.Text(text));
  return block;
}
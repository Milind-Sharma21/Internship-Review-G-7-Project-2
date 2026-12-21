import { randomUUID } from 'node:crypto';
import * as Y from 'yjs';
import { isNodeKind } from '../models/ast';
import type { AstNode, NodeKind } from '../models/ast';

// The name of the list that holds all blocks inside the Yjs document
export const BLOCKS_KEY = 'blocks';

// Returns the shared array of blocks from a Yjs document
export function getBlocks(doc: Y.Doc): Y.Array<Y.Map<unknown>> {
  return doc.getArray<Y.Map<unknown>>(BLOCKS_KEY);
}

// Creates one block in Yjs form
export function createYBlock(
  kind: NodeKind,
  text: string,
  extra: { level?: number; language?: string } = {},
  nodeId: string = randomUUID(),
): Y.Map<unknown> {
  const block = new Y.Map<unknown>();
  block.set('nodeId', nodeId);
  block.set('kind', kind);
  if (kind === 'heading') block.set('level', extra.level ?? 1);
  if (extra.language !== undefined) block.set('language', extra.language);
  block.set('text', new Y.Text(text));
  return block;
}

// Converts one AST block into a Yjs block
function astToYBlock(node: AstNode): Y.Map<unknown> {
  // a bullet list becomes one text with one item per line
  const text =
    node.kind === 'bulletList' ? node.children.map((child) => child.text).join('\n') : node.text;
  return createYBlock(
    node.kind,
    text,
    { level: node.level, language: node.language },
    node.nodeId,
  );
}

// Fills an empty Yjs document from the blocks stored in MongoDB
export function seedYDoc(doc: Y.Doc, nodes: readonly AstNode[]): void {
  doc.transact(() => {
    getBlocks(doc).push(nodes.map(astToYBlock));
  });
}

// Turns the live Yjs document back into an AST tree (to save in MongoDB)
export function yDocToAst(doc: Y.Doc): AstNode[] {
  const result: AstNode[] = [];

  for (const block of getBlocks(doc).toArray()) {
    const kind = block.get('kind');
    const nodeId = block.get('nodeId');
    const text = block.get('text');

    // skip anything that is not a valid block
    if (typeof kind !== 'string' || !isNodeKind(kind)) continue;
    if (typeof nodeId !== 'string' || !(text instanceof Y.Text)) continue;

    const content = text.toString();
    const level = block.get('level');
    const language = block.get('language');

    const node: AstNode = { nodeId, kind, text: content, children: [] };
    if (typeof level === 'number') node.level = level;
    if (typeof language === 'string') node.language = language;

    if (kind === 'bulletList') {
      node.text = '';
      node.children = content
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map(
          (line, index): AstNode => ({
            nodeId: `${nodeId}-item-${index}`,
            kind: 'listItem',
            text: line,
            children: [],
          }),
        );
    }

    result.push(node);
  }

  return result;
}
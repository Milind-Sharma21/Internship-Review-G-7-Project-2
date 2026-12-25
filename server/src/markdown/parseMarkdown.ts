import { randomUUID } from 'node:crypto';
import type { AstNode, NodeKind } from '../models/ast';

// Builds one block with a fresh unique id
function makeNode(
  kind: NodeKind,
  text: string,
  extra: { level?: number; language?: string } = {},
  children: AstNode[] = [],
): AstNode {
  const node: AstNode = { nodeId: randomUUID(), kind, text, children };
  if (extra.level !== undefined) node.level = extra.level;
  if (extra.language !== undefined && extra.language !== '') node.language = extra.language;
  return node;
}

// The patterns that recognize each Markdown shape
const FENCE_OPEN = /^```(\w*)\s*$/;
const FENCE_CLOSE = /^```\s*$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^\s*[-*]\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;

// True if this line begins a new kind of block
function startsBlock(line: string): boolean {
  return line.startsWith('```') || HEADING.test(line) || BULLET.test(line) || QUOTE.test(line);
}

/**
 * Converts Markdown text into the block tree used by SyncDoc.
 *   # Title        -> heading (level 1 to 6)
 *   plain lines    -> paragraph
 *   - item         -> bulletList with listItem children
 *   > text         -> quote
 *   code in fences -> code (with the language name)
 */
export function parseMarkdown(markdown: string): AstNode[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const nodes: AstNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // skip blank lines
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // code block
    const fence = FENCE_OPEN.exec(line);
    if (fence) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE_CLOSE.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1; // skip the closing fence
      nodes.push(makeNode('code', code.join('\n'), { language: fence[1] }));
      continue;
    }

    // heading
    const heading = HEADING.exec(line);
    if (heading) {
      nodes.push(makeNode('heading', heading[2].trim(), { level: heading[1].length }));
      i += 1;
      continue;
    }

    // bullet list (all the following list lines belong to one list)
    if (BULLET.test(line)) {
      const items: AstNode[] = [];
      while (i < lines.length) {
        const match = BULLET.exec(lines[i]);
        if (!match) break;
        items.push(makeNode('listItem', match[1].trim()));
        i += 1;
      }
      nodes.push(makeNode('bulletList', '', {}, items));
      continue;
    }

    // quote
    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length) {
        const match = QUOTE.exec(lines[i]);
        if (!match) break;
        quoted.push(match[1]);
        i += 1;
      }
      nodes.push(makeNode('quote', quoted.join('\n')));
      continue;
    }

    // paragraph: always take the first line, then continue until a blank line or a new block
    const paragraph: string[] = [line.trim()];
    i += 1;
    while (i < lines.length && lines[i].trim() !== '' && !startsBlock(lines[i])) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    nodes.push(makeNode('paragraph', paragraph.join(' ')));
  }

  return nodes;
}
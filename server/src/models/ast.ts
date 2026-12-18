// The kinds of blocks a document can have
export const NODE_KINDS = [
  'heading',
  'paragraph',
  'code',
  'quote',
  'bulletList',
  'listItem',
] as const;

export type NodeKind = (typeof NODE_KINDS)[number];

// One block in the document tree
export interface AstNode {
  nodeId: string; // unique id of this block
  kind: NodeKind; // what type of block it is
  text: string; // the text inside the block
  level?: number; // heading size 1..6 (only for headings)
  language?: string; // programming language (only for code blocks)
  parentId?: string | null; // filled automatically on Day 4
  order?: number; // position among siblings, filled on Day 4
  children: AstNode[]; // blocks inside this block
}

export function isNodeKind(value: string): value is NodeKind {
  return (NODE_KINDS as readonly string[]).includes(value);
}

// Which kinds may be placed directly inside which kind
export const ALLOWED_CHILDREN: Record<NodeKind, readonly NodeKind[]> = {
  heading: [],
  paragraph: [],
  code: [],
  quote: [],
  bulletList: ['listItem'],
  listItem: [],
};

// Which kinds may be placed at the top level of a document
export const ROOT_ALLOWED: readonly NodeKind[] = [
  'heading',
  'paragraph',
  'code',
  'quote',
  'bulletList',
];

export const MAX_DEPTH = 6;
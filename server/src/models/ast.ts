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
  parentId?: string | null; // filled automatically by the hook
  order?: number; // position among siblings, filled by the hook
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

export interface ValidationIssue {
  path: string;
  message: string;
}

/**
 * Walks the whole tree (recursively). It:
 *  1. reports problems (wrong nesting, duplicate ids, bad heading level, too deep)
 *  2. writes parentId and order into every block
 */
export function validateAndLink(roots: readonly AstNode[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Set<string>();

  const visit = (
    node: AstNode,
    parent: AstNode | null,
    order: number,
    depth: number,
    path: string,
  ): void => {
    if (depth > MAX_DEPTH) {
      issues.push({ path, message: `max depth ${MAX_DEPTH} exceeded` });
      return;
    }

    if (seen.has(node.nodeId)) {
      issues.push({ path, message: `duplicate nodeId ${node.nodeId}` });
    }
    seen.add(node.nodeId);

    const allowed = parent === null ? ROOT_ALLOWED : ALLOWED_CHILDREN[parent.kind];
    if (!allowed.includes(node.kind)) {
      const where = parent === null ? 'the document root' : `a ${parent.kind}`;
      issues.push({ path, message: `${node.kind} is not allowed inside ${where}` });
    }

    if (
      node.kind === 'heading' &&
      (node.level === undefined || node.level < 1 || node.level > 6)
    ) {
      issues.push({ path, message: 'heading needs a level from 1 to 6' });
    }

    // record the relationship
    node.parentId = parent === null ? null : parent.nodeId;
    node.order = order;

    // go into the children (this is the recursion)
    let index = 0;
    for (const child of node.children) {
      visit(child, node, index, depth + 1, `${path}.children[${index}]`);
      index += 1;
    }
  };

  let rootIndex = 0;
  for (const root of roots) {
    visit(root, null, rootIndex, 1, `blocks[${rootIndex}]`);
    rootIndex += 1;
  }
  return issues;
}
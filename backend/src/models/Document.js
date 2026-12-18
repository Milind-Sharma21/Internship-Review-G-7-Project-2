const mongoose = require('mongoose');

const ALLOWED_NODE_TYPES = [
  'document',
  'heading',
  'paragraph',
  'list',
  'list_item',
  'code',
  'blockquote',
];

const MAX_AST_DEPTH = 20;

/**
 * Recursive AST Node Schema.
 * Represents a single block in the document tree (heading, paragraph, list, code, etc.).
 */
const ASTNodeSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: [true, 'AST node id is required'],
      trim: true,
    },
    type: {
      type: String,
      required: [true, 'AST node type is required'],
      enum: {
        values: ALLOWED_NODE_TYPES,
        message: 'Invalid AST node type: {VALUE}',
      },
    },
    content: {
      type: String,
      default: '',
    },
    attributes: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    parentId: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

// Self-reference so each ASTNode can contain nested child ASTNodes
ASTNodeSchema.add({
  children: {
    type: [ASTNodeSchema],
    default: [],
  },
});

/**
 * Recursively validates an AST tree for:
 * - Valid node types and non-empty unique IDs
 * - Proper parent-child relationships (e.g., list_item only inside list)
 * - Valid block attributes (e.g., heading level 1..6)
 * - Maximum nesting depth
 *
 * Also synchronizes each node's `parentId` with its actual parent in the tree.
 *
 * @param {object} node - Current AST node
 * @param {object} [options]
 * @param {Set<string>} [options.seenIds] - Tracks unique node IDs across the document
 * @param {string|null} [options.parentId] - Expected parent node ID
 * @param {string|null} [options.parentType] - Expected parent node type
 * @param {number} [options.depth] - Current tree depth
 */
function validateASTNode(
  node,
  { seenIds = new Set(), parentId = null, parentType = null, depth = 0 } = {}
) {
  if (!node || typeof node !== 'object') {
    throw new Error('AST node must be an object');
  }

  if (depth > MAX_AST_DEPTH) {
    throw new Error(`AST exceeds maximum nesting depth of ${MAX_AST_DEPTH}`);
  }

  if (!node.id || typeof node.id !== 'string' || !node.id.trim()) {
    throw new Error('Every AST node must have a non-empty string id');
  }

  if (seenIds.has(node.id)) {
    throw new Error(`Duplicate AST node id detected: "${node.id}"`);
  }
  seenIds.add(node.id);

  if (!ALLOWED_NODE_TYPES.includes(node.type)) {
    throw new Error(`Invalid AST node type "${node.type}" on node "${node.id}"`);
  }

  if (depth === 0 && node.type !== 'document') {
    throw new Error('Root AST node must have type "document"');
  }

  if (depth > 0 && node.type === 'document') {
    throw new Error('Nested node cannot have type "document"');
  }

  if (node.type === 'list_item' && parentType !== 'list') {
    throw new Error(`"list_item" node "${node.id}" must be a direct child of a "list" node`);
  }

  if (parentType === 'list' && node.type !== 'list_item') {
    throw new Error(`"list" node "${parentId}" can only contain "list_item" children`);
  }

  if (node.type === 'heading' && node.attributes && node.attributes.level !== undefined) {
    const level = node.attributes.level;
    if (!Number.isInteger(level) || level < 1 || level > 6) {
      throw new Error(`Heading "${node.id}" level must be an integer between 1 and 6`);
    }
  }

  if (node.type === 'list' && node.attributes && node.attributes.ordered !== undefined) {
    if (typeof node.attributes.ordered !== 'boolean') {
      throw new Error(`List "${node.id}" ordered attribute must be a boolean`);
    }
  }

  // Keep parentId relationship consistent with tree position
  node.parentId = parentId;

  const children = Array.isArray(node.children) ? node.children : [];
  for (const child of children) {
    validateASTNode(child, {
      seenIds,
      parentId: node.id,
      parentType: node.type,
      depth: depth + 1,
    });
  }
}

/**
 * Main SyncDoc Document Schema.
 */
const DocumentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Document title is required'],
      trim: true,
      default: 'Untitled Document',
    },
    content: {
      type: ASTNodeSchema,
      required: true,
      default: () => ({
        id: 'root',
        type: 'document',
        content: '',
        attributes: {},
        parentId: null,
        children: [],
      }),
    },
    yjsState: {
      type: Buffer,
      default: null,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
  }
);

// Recursive pre-save validation for the entire AST structure
DocumentSchema.pre('save', function () {
  validateASTNode(this.content);
});

const Document = mongoose.model('Document', DocumentSchema);

module.exports = {
  Document,
  ASTNodeSchema,
  ALLOWED_NODE_TYPES,
  validateASTNode,
};

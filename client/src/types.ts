// The kinds of blocks the toolbar can add
export const BLOCK_KINDS = ['heading', 'paragraph', 'code', 'quote', 'bulletList'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export type NodeKind = BlockKind | 'listItem';

// One block of a document
export interface AstNode {
  nodeId: string;
  kind: NodeKind;
  text: string;
  level?: number;
  language?: string;
  children: AstNode[];
}

// What the list page needs
export interface DocumentSummary {
  id: string;
  title: string;
  updatedAt: string;
}

// What the document page needs
export interface DocumentDetail extends DocumentSummary {
  blocks: AstNode[];
}

// A person using the editor
export interface UserInfo {
  name: string;
  color: string;
}

// The note every browser shares about itself
export interface PeerState {
  user: UserInfo;
  editingBlockId: string | null;
  editingSince: number;
}
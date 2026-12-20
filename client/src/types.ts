export type NodeKind =
  | 'heading'
  | 'paragraph'
  | 'code'
  | 'quote'
  | 'bulletList'
  | 'listItem';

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
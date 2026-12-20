import type { AstNode } from '../types';

function AstNodeView({ node }: { node: AstNode }) {
  switch (node.kind) {
    case 'heading': {
      const Tag = `h${node.level ?? 1}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      return <Tag>{node.text}</Tag>;
    }
    case 'paragraph':
      return <p>{node.text}</p>;
    case 'code':
      return (
        <pre>
          <code>{node.text}</code>
        </pre>
      );
    case 'quote':
      return <blockquote>{node.text}</blockquote>;
    case 'bulletList':
      return (
        <ul>
          {node.children.map((child) => (
            <AstNodeView key={child.nodeId} node={child} />
          ))}
        </ul>
      );
    case 'listItem':
      return <li>{node.text}</li>;
  }
}

export function AstView({ nodes }: { nodes: AstNode[] }) {
  return (
    <>
      {nodes.map((node) => (
        <AstNodeView key={node.nodeId} node={node} />
      ))}
    </>
  );
}
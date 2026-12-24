import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { createYBlock, getBlocks } from '../collab/yBlocks';
import { usePeers } from '../collab/usePeers';
import type { CollabSession, ConnectionStatus } from '../collab/useCollabDoc';
import { BLOCK_KINDS } from '../types';
import type { BlockKind } from '../types';
import { Block } from './Block';
import { PresenceBar } from './PresenceBar';

// Keeps a list of blocks that updates when blocks are added or removed
function useBlocks(doc: Y.Doc): Y.Map<unknown>[] {
  const [blocks, setBlocks] = useState<Y.Map<unknown>[]>(() => getBlocks(doc).toArray());

  useEffect(() => {
    const array = getBlocks(doc);
    const update = (): void => setBlocks(array.toArray());
    update();
    array.observe(update);
    return () => array.unobserve(update);
  }, [doc]);

  return blocks;
}

interface Props {
  session: CollabSession;
  status: ConnectionStatus;
}

export function BlockEditor({ session, status }: Props) {
  const { doc, provider } = session;
  const blocks = useBlocks(doc);
  const peers = usePeers(provider.awareness);

  const addBlock = (kind: BlockKind): void => {
    getBlocks(doc).push([createYBlock(kind)]);
  };

  const removeBlock = (block: Y.Map<unknown>): void => {
    const array = getBlocks(doc);
    const index = array.toArray().indexOf(block);
    if (index >= 0) array.delete(index, 1);
  };

  return (
    <div className="editor">
      <PresenceBar peers={peers} selfId={provider.awareness.clientID} status={status} />

      <div className="toolbar">
        {BLOCK_KINDS.map((kind) => (
          <button key={kind} type="button" className="ghost" onClick={() => addBlock(kind)}>
            + {kind}
          </button>
        ))}
      </div>

      {blocks.map((block) => (
        <Block
          key={String(block.get('nodeId'))}
          block={block}
          awareness={provider.awareness}
          peers={peers}
          onDelete={removeBlock}
        />
      ))}
    </div>
  );
}
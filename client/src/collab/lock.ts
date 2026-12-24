import type { Awareness } from 'y-protocols/awareness';
import type { PeerState } from '../types';

/**
 * Block locking rule: whoever started editing a block first owns it.
 * If two people started at exactly the same moment, the lower client id wins.
 * Returns the owner if it is somebody else, or null if the block is free
 * or owned by me.
 */
export function findLockOwner(
  nodeId: string,
  selfId: number,
  peers: ReadonlyMap<number, PeerState>,
): PeerState | null {
  let ownerId: number | null = null;
  let owner: PeerState | null = null;

  for (const [clientId, peer] of peers) {
    if (peer.editingBlockId !== nodeId) continue;
    const isBetter =
      owner === null ||
      peer.editingSince < owner.editingSince ||
      (peer.editingSince === owner.editingSince && ownerId !== null && clientId < ownerId);
    if (isBetter) {
      owner = peer;
      ownerId = clientId;
    }
  }

  return ownerId === null || ownerId === selfId ? null : owner;
}

// Tells everyone which block I am editing (null = none)
export function setEditing(awareness: Awareness, blockId: string | null): void {
  awareness.setLocalStateField('editingBlockId', blockId);
  awareness.setLocalStateField('editingSince', blockId === null ? 0 : Date.now());
}